import type { Config } from "tailwindcss";

const config: Config = {
  // Claro/oscuro por atributo en <html data-theme="dark"> (estándar Escriba).
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--enc-border))",
        input: "hsl(var(--enc-input))",
        ring: "hsl(var(--enc-ring))",
        background: "hsl(var(--enc-background))",
        foreground: "hsl(var(--enc-foreground))",
        primary: {
          DEFAULT: "hsl(var(--enc-primary))",
          foreground: "hsl(var(--enc-primary-foreground))",
        },
      },
    },
  },
  plugins: [],
};

export default config;
