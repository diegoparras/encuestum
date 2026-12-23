"""Que nadie entre a la cuenta de otra persona: tokens de otra cosa, SSO con un
dominio ajeno, cuentas creadas con un email que no es propio y sesiones viejas."""

import uuid

from app.config import get_settings
from app.lti.state import LTI_PURPOSE
from app.security import create_purpose_token
from tests.conftest import new_client, register
from tests.test_colaboracion import ISSUER, _login_sso, _org_id, _probar_dominio, idp  # noqa: F401


def _me(token):
    c = new_client()
    c.cookies.set(get_settings().session_cookie, token)
    return c.get("/api/v1/auth/me").status_code


def test_un_token_de_otra_cosa_no_abre_una_sesion():
    c = new_client()
    uid = register(c)[2]["user"]["id"]
    assert _me(c.cookies.get(get_settings().session_cookie)) == 200
    # La cookie del LMS lleva el `sub` que quiera la plataforma; los enlaces por
    # email llevan el del usuario. Todos firmados con el mismo secreto.
    for proposito in (LTI_PURPOSE, "verify", "reset", "survey_access"):
        assert _me(create_purpose_token(proposito, {"sub": uid, "e": 0}, ttl_hours=1)) == 401


def test_sso_de_un_dominio_ajeno_no_entra_a_la_cuenta(idp):  # noqa: F811
    victima = new_client()
    register(victima, email="victima@ajeno.edu")
    atacante = new_client()
    register(atacante)
    atacante.put("/api/v1/sso", json={"issuer": ISSUER, "client_id": "encuestum", "client_secret": "s3cret",
                                      "domains": ["ajeno.edu"], "enforce": True})
    _, destino = _login_sso(idp, "victima@ajeno.edu")
    assert "sso_error=not_configured" in destino
    # Tampoco le corta el ingreso con contraseña ni le ocupa el dominio.
    assert new_client().post("/api/v1/auth/login", json={
        "email": "victima@ajeno.edu", "password": "supersecret1"}).status_code == 200
    # El registro de una organización no le sirve a otra.
    prueba = atacante.get("/api/v1/sso").json()["domain_checks"][0]
    duena = new_client()
    register(duena)
    duena.put("/api/v1/sso", json={"issuer": ISSUER, "client_id": "encuestum", "client_secret": "s3cret",
                                   "domains": ["ajeno.edu"]})
    idp["dns"][prueba["record_name"]] = [prueba["record_value"]]
    assert duena.post("/api/v1/sso/verify", json={"domain": "ajeno.edu"}).status_code == 409
    _probar_dominio(idp, duena, "ajeno.edu")
    # Y una vez probado, nadie más lo puede cargar.
    r = atacante.post("/api/v1/sso/verify", json={"domain": "ajeno.edu"})
    assert r.status_code == 409 and "otra organización" in r.json()["detail"]
    duena.delete("/api/v1/sso")
    atacante.delete("/api/v1/sso")


def test_sacar_un_dominio_obliga_a_probarlo_de_nuevo(idp):  # noqa: F811
    admin = new_client()
    register(admin)
    base = {"issuer": ISSUER, "client_id": "encuestum", "client_secret": "s3cret"}
    admin.put("/api/v1/sso", json={**base, "domains": ["uno.edu", "dos.edu"]})
    _probar_dominio(idp, admin, "uno.edu")
    estado = lambda: {d["domain"]: d["verified"] for d in admin.get("/api/v1/sso").json()["domain_checks"]}  # noqa: E731
    assert estado() == {"uno.edu": True, "dos.edu": False}
    admin.put("/api/v1/sso", json={**base, "domains": ["dos.edu"]})
    admin.put("/api/v1/sso", json={**base, "domains": ["uno.edu", "dos.edu"]})
    assert estado() == {"uno.edu": False, "dos.edu": False}
    admin.delete("/api/v1/sso")


def test_ocupar_el_email_de_otro_no_deja_adentro(idp):  # noqa: F811
    admin = new_client()
    register(admin, email="dire@liceo.edu")
    org = _org_id(admin)
    admin.put("/api/v1/sso", json={"issuer": ISSUER, "client_id": "encuestum", "client_secret": "s3cret",
                                   "domains": ["liceo.edu"]})
    _probar_dominio(idp, admin, "liceo.edu")
    # Alguien se registra antes con el email de una docente…
    intruso = new_client()
    register(intruso, email="nueva@liceo.edu")
    # …y cuando ella entra por su SSO, la cuenta pasa a ser sólo suya.
    c, _ = _login_sso(idp, "nueva@liceo.edu")
    assert org in {o["id"] for o in c.get("/api/v1/auth/me").json()["orgs"]}
    assert intruso.get("/api/v1/auth/me").status_code == 401
    assert new_client().post("/api/v1/auth/login", json={
        "email": "nueva@liceo.edu", "password": "supersecret1"}).status_code == 401
    # Con SSO obligatorio, ese dominio tampoco se registra por afuera.
    admin.put("/api/v1/sso", json={"issuer": ISSUER, "client_id": "encuestum", "domains": ["liceo.edu"], "enforce": True})
    r = new_client().post("/api/v1/auth/register", json={"email": "otra@liceo.edu", "password": "supersecret1"})
    assert r.status_code == 403 and r.json()["detail"]["code"] == "sso_required"
    admin.delete("/api/v1/sso")


def test_cambiar_la_contrasena_cierra_las_sesiones_y_gasta_el_enlace():
    email = f"r{uuid.uuid4().hex[:8]}@example.com"
    c = new_client()
    uid = register(c, email=email)[2]["user"]["id"]
    enlace = create_purpose_token("reset", {"sub": uid, "e": 0}, ttl_hours=1)
    assert new_client().post("/api/v1/auth/reset-password", json={"token": enlace, "password": "otra-clave-9"}).status_code == 200
    assert c.get("/api/v1/auth/me").status_code == 401
    assert new_client().post("/api/v1/auth/reset-password", json={"token": enlace, "password": "tercera-clave"}).status_code == 400
    assert new_client().post("/api/v1/auth/login", json={"email": email, "password": "otra-clave-9"}).status_code == 200


def test_con_verificacion_obligatoria_no_hay_sesion_hasta_verificar(monkeypatch):
    monkeypatch.setattr(get_settings(), "require_email_verification", True)
    c = new_client()
    email = f"v{uuid.uuid4().hex[:8]}@example.com"
    r = c.post("/api/v1/auth/register", json={"email": email, "password": "supersecret1"})
    assert r.status_code == 201 and r.json()["needs_verification"] is True
    assert c.get("/api/v1/auth/me").status_code == 401
    # Tampoco se la puede sumar a una organización sin invitación.
    monkeypatch.setattr(get_settings(), "require_email_verification", False)
    admin = new_client()
    register(admin)
    monkeypatch.setattr(get_settings(), "require_email_verification", True)
    alta = f"/api/v1/orgs/{_org_id(admin)}/members"
    assert admin.post(alta, json={"email": email, "role": "member"}).status_code == 409
    token = create_purpose_token("verify", {"sub": r.json()["user"]["id"]}, ttl_hours=1)
    assert c.post("/api/v1/auth/verify-email", json={"token": token}).status_code == 200
    assert c.post("/api/v1/auth/login", json={"email": email, "password": "supersecret1"}).status_code == 200
    assert admin.post(alta, json={"email": email, "role": "member"}).status_code == 201
