"""Lo que un campus necesita para conectarse con una clave de API: crear y
editar encuestas, invitar, y saber quién respondió sin adivinarlo."""

import asyncio
import json
import uuid

from tests.conftest import new_client, register

EXT = "/api/v1/ext"
FORM = {"pages": [{"name": "p", "elements": [
    {"type": "comment", "name": "q1", "title": "¿Por qué?"},
    {"type": "text", "name": "mail", "title": "Tu correo"},
]}]}


def _clave(c, scope="write"):
    k = c.post("/api/v1/api-keys", json={"name": "Campus", "scope": scope}).json()["key"]
    return {"Authorization": f"Bearer {k}"}


def _avisos(monkeypatch, sid, rid):
    """Los avisos que saldrían, uno por destino."""
    import app.webhooks as wh

    salieron = []

    async def fake(url, secret, payload, event="response.created"):
        salieron.append((url, json.loads(json.dumps(payload))))
        return True

    monkeypatch.setattr(wh, "post_webhook", fake)

    async def correr():
        from sqlmodel import select

        from app.db import _session_maker
        from app.models import Webhook

        async with _session_maker() as s:
            hooks = (await s.scalars(select(Webhook).order_by(Webhook.created_at))).all()
        for h in hooks:
            await wh.deliver_job({"webhook_id": str(h.id), "survey_id": sid, "response_id": rid}, None)

    asyncio.run(correr())
    return dict(salieron)


def _responder(c, h, sid, slug, email, **respuestas):
    api = new_client()
    cod = api.get(f"{EXT}/surveys/{sid}/invitees", params={"email": email}, headers=h).json()[0]["code"]
    tok = api.post(f"/api/v1/survey/public/{slug}/access", json={"email": email, "code": cod}).json()["access_token"]
    r = api.post(f"/api/v1/survey/public/{slug}/submit", json={"answers": respuestas, "access_token": tok})
    assert r.status_code == 201, r.text


def _ultima(c, sid):
    return c.get(f"/api/v1/survey/surveys/{sid}/gradebook").json()["rows"][0]["response_id"]


def test_crear_y_editar_con_clave():
    c = new_client(); register(c)
    h, lee, api = _clave(c), _clave(c, "read"), new_client()
    assert api.get(f"{EXT}/me", headers=lee).json()["key"] == {"name": "Campus", "scope": "read"}

    cuerpo = {"title": "Entrega 05", "json_schema": FORM, "access_mode": "list"}
    assert api.post(f"{EXT}/surveys", json=cuerpo, headers=lee).status_code == 403
    r = api.post(f"{EXT}/surveys", json=cuerpo, headers=h)
    assert r.status_code == 201, r.text
    s = r.json()
    assert (s["status"], s["access_mode"], s["title"]) == ("draft", "list", "Entrega 05")

    assert [x["access_mode"] for x in api.get(f"{EXT}/surveys", headers=lee).json()] == ["list"]

    # Lo que rompería el editor no entra.
    for mal in ({}, {"pages": "x"}, {"pages": [{"elements": [{"type": "text"}]}]},
                {"pages": [{"elements": [{"name": "a"}, {"name": "a"}]}]}):
        assert api.post(f"{EXT}/surveys", json={"title": "x", "json_schema": mal}, headers=h).status_code == 422

    # Editar toca sólo lo que se manda, y nunca publica.
    u = f"{EXT}/surveys/{s['id']}"
    assert api.patch(u, json={"title": "Otra"}, headers=lee).status_code == 403
    r = api.patch(u, json={"title": "Otra", "status": "published"}, headers=h).json()
    assert (r["title"], r["status"], r["json_schema"]) == ("Otra", "draft", FORM)
    nuevo = {"pages": [{"name": "p", "elements": [{"type": "text", "name": "q9"}]}]}
    assert api.patch(u, json={"json_schema": nuevo}, headers=h).json()["json_schema"] == nuevo
    # El formulario pisado se puede recuperar.
    v = c.get(f"/api/v1/survey/surveys/{s['id']}/versions").json()
    assert len(v) == 2

    # Otra organización, ni verla ni tocarla.
    o = new_client(); register(o)
    ajena = _clave(o)
    assert api.patch(u, json={"title": "x"}, headers=ajena).status_code == 404
    assert api.get(f"{u}/invitees", headers=ajena).status_code == 404


def test_el_aviso_dice_quien_respondio(monkeypatch):
    c = new_client(); _, _, me = register(c)
    org, h, api = me["orgs"][0]["id"], _clave(c), new_client()
    hooks = f"/api/v1/orgs/{org}/webhooks"
    a = c.post(hooks, json={"url": "https://example.com/viejo"}).json()
    b = c.post(hooks, json={"url": "https://example.com/campus", "include_respondent": True}).json()
    assert (a["include_respondent"], b["include_respondent"]) == (False, True)

    s = api.post(f"{EXT}/surveys", json={"title": "E", "json_schema": FORM, "access_mode": "list"}, headers=h).json()
    sid = s["id"]
    c.post(f"/api/v1/survey/surveys/{sid}/publish")
    api.post(f"{EXT}/surveys/{sid}/invitees", json={"invitees": [{"email": "ana@ejemplo.com", "name": "Ana"}]}, headers=h)
    assert api.get(f"{EXT}/surveys/{sid}/invitees", headers=_clave(c, "read")).status_code == 403

    # Ana entra con su invitación y escribe el correo de otra persona.
    _responder(c, h, sid, s["slug"], "ana@ejemplo.com", q1="porque sí", mail="luis@ejemplo.com")
    rid = _ultima(c, sid)
    ana = {"email": "ana@ejemplo.com", "name": "Ana", "verified_by": "invitation", "issuer": None}
    salio = _avisos(monkeypatch, sid, rid)
    assert "respondent" not in salio["https://example.com/viejo"]["response"]
    assert salio["https://example.com/campus"]["response"]["respondent"] == ana
    q = f"{EXT}/surveys/{sid}/responses/{rid}/respondent"
    assert api.get(q, headers=h).json() == ana

    # Se puede apagar, y queda en el registro sin la URL entera.
    r = c.patch(f"{hooks}/{b['id']}", json={"include_respondent": False})
    assert r.status_code == 200 and r.json()["include_respondent"] is False
    assert "respondent" not in _avisos(monkeypatch, sid, rid)["https://example.com/campus"]["response"]
    otro = new_client(); register(otro)
    assert otro.patch(f"{hooks}/{b['id']}", json={"include_respondent": True}).status_code == 404

    # Si después la marcan anónima, no se dice más.
    c.put(f"/api/v1/survey/surveys/{sid}", json={"anonymous": True})
    assert api.get(q, headers=h).json() is None


def test_un_correo_escrito_no_identifica():
    """En una encuesta abierta la planilla muestra el correo que la persona
    escribió. Para otro sistema eso no puede valer como identidad."""
    c = new_client(); register(c)
    h, api = _clave(c), new_client()
    s = api.post(f"{EXT}/surveys", json={"title": "E", "json_schema": FORM}, headers=h).json()
    c.post(f"/api/v1/survey/surveys/{s['id']}/publish")
    api.post(f"/api/v1/survey/public/{s['slug']}/submit", json={"answers": {"q1": "x", "mail": "luis@ejemplo.com"}})
    fila = c.get(f"/api/v1/survey/surveys/{s['id']}/gradebook").json()["rows"][0]
    assert fila["email"] == "luis@ejemplo.com"
    base = f"{EXT}/surveys/{s['id']}/responses"
    assert api.get(f"{base}/{fila['response_id']}/respondent", headers=h).json() is None
    assert api.get(f"{base}/{uuid.uuid4()}/respondent", headers=h).status_code == 404


def test_lo_que_presenta_un_campus():
    from types import SimpleNamespace as N

    from app.identity import verified_respondent

    class Sesion:
        def __init__(self, link):
            self.link = link

        async def get(self, modelo, _):
            return self.link if modelo.__name__ == "LtiResourceLink" else N(issuer="https://campus.edu")

    r = N(respondent_code=None, respondent_email="ana@ejemplo.com", lti_link_id=uuid.uuid4(), lti_sub="7", mod_site_id=None)
    ver = lambda link, resp=r, anon=False: asyncio.run(verified_respondent(Sesion(link), N(id=1, anonymous=anon), resp))  # noqa: E731
    con = N(anonymous=False, platform_id=1)
    assert ver(con) == {"email": "ana@ejemplo.com", "name": None, "verified_by": "lms", "issuer": "https://campus.edu"}
    assert ver(N(anonymous=True, platform_id=1)) is None
    assert ver(con, anon=True) is None
    suelto = N(respondent_code=None, respondent_email="ana@ejemplo.com", lti_link_id=None, lti_sub=None, mod_site_id=None)
    assert ver(con, suelto) is None
