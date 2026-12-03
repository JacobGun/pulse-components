import { fileURLToPath } from "node:url";

import { nodeResolve } from "@rollup/plugin-node-resolve";
import { rollup } from "rollup";

import { expect, test } from "./fixtures";

test.describe("m3e-icon", () => {
  test("renders both fill states of each opt-in Material Symbol without a font request", async ({ page }) => {
    const iconNames = ["home", "fact_check", "palette"];
    const imports = ["@pulse/web/icon", ...iconNames.map((name) => `@pulse/web/icon/material/${name}`)];
    const entry = "\0material-icon-consumer";
    const bundle = await rollup({
      input: entry,
      plugins: [
        {
          name: "material-icon-consumer",
          resolveId(id) {
            if (id === entry) return entry;
            if (imports.includes(id)) return fileURLToPath(import.meta.resolve(id));
          },
          load(id) {
            if (id === entry) return imports.map((specifier) => `import ${JSON.stringify(specifier)};`).join("\n");
          },
        },
        nodeResolve({ browser: true }),
      ],
      onwarn(warning, warn) {
        if (warning.code === "UNRESOLVED_IMPORT") throw new Error(warning.message);
        warn(warning);
      },
    });

    try {
      const { output: [script] } = await bundle.generate({ format: "esm" });
      const requests: string[] = [];
      await page.route("**/*", (route) => {
        requests.push(route.request().url());
        return route.abort();
      });
      await page.setContent(
        iconNames
          .map(
            (name) =>
              `<m3e-icon name="${name}"></m3e-icon><m3e-icon name="${name}" filled aria-label="${name}"></m3e-icon>`,
          )
          .join(""),
      );
      await page.addScriptTag({ type: "module", content: script.code });

      for (const name of iconNames) {
        const outlined = page.locator(`m3e-icon[name="${name}"]:not([filled])`);
        const filled = page.getByRole("img", { name, exact: true });
        for (const icon of [outlined, filled]) {
          await expect(icon.locator("svg")).toHaveAttribute("viewBox", "0 -960 960 960");
          await expect(icon.locator("svg path")).toHaveAttribute("d", /^M.+/i);
          await expect(icon.locator(".icon")).toHaveCount(0);
        }
        await expect(outlined).toHaveAttribute("aria-hidden", "true");
        await expect(filled).not.toHaveAttribute("aria-hidden", "true");
        expect(await outlined.locator("path").getAttribute("d")).not.toBe(await filled.locator("path").getAttribute("d"));
      }
      expect(requests).toEqual([]);
    } finally {
      await bundle.close();
    }
  });

  test("renders the icon name as a decorative symbol by default", async ({ page, render }) => {
    await render(`<m3e-icon name="home"></m3e-icon>`);
    const icon = page.locator("m3e-icon");

    await expect(icon).toHaveAttribute("aria-hidden", "true");
    await expect(icon.locator(".icon")).toHaveText("home");
    await expect(icon.locator(".icon")).toHaveAttribute("aria-hidden", "true");
    await expect(icon.locator(".icon")).toHaveAttribute("translate", "no");
    await expect(page.getByRole("img")).toHaveCount(0);
  });

  test("exposes a labeled icon to assistive technology", async ({ page, render }) => {
    await render(`<m3e-icon name="home" aria-label="Home"></m3e-icon>`);
    const icon = page.getByRole("img", { name: "Home" });

    await expect(icon).toBeVisible();
    await expect(icon).not.toHaveAttribute("aria-hidden", "true");
  });

  test("supports variants, fill, grade, weight, and optical size", async ({ page, render }) => {
    await render(`
      <m3e-icon id="icon" name="favorite" variant="rounded" filled grade="high" weight="600" optical-size="32"></m3e-icon>
    `);
    const icon = page.locator("#icon");

    await expect(icon).toHaveAttribute("variant", "rounded");
    await expect(icon).toHaveAttribute("filled", "");
    await expect(icon).toHaveJSProperty("grade", "high");
    await expect(icon).toHaveJSProperty("weight", 600);
    await expect(icon).toHaveJSProperty("opticalSize", 32);
    await expect(icon.locator(".icon")).toHaveCSS("--_icon-fill", "1");
    await expect(icon.locator(".icon")).toHaveCSS("--_icon-grade", "200");
    await expect(icon.locator(".icon")).toHaveCSS("--_icon-weight", "600");
    await expect(icon.locator(".icon")).toHaveCSS("--_icon-optical-size", "32");
    expect(await icon.evaluate((element) => element.matches(":state(--rounded)"))).toBe(true);
  });

  test("falls back to supported variant, grade, and weight values", async ({ page, render }) => {
    await render(`
      <m3e-icon id="icon" name="home" variant="unsupported" grade="unsupported" weight="450"></m3e-icon>
    `);
    const icon = page.locator("#icon");

    await expect(icon).toHaveJSProperty("variant", "outlined");
    await expect(icon).toHaveJSProperty("grade", "medium");
    await expect(icon).toHaveJSProperty("weight", 400);
    expect(await icon.evaluate((element) => element.matches(":state(--outlined)"))).toBe(true);
  });

  test("keeps an accessible label when the icon name changes", async ({ page, render }) => {
    await render(`<m3e-icon id="icon" name="home" aria-label="Current icon"></m3e-icon>`);
    const icon = page.locator("#icon");

    await icon.evaluate((element) => {
      element.setAttribute("name", "settings");
    });

    await expect(icon.locator(".icon")).toHaveText("settings");
    await expect(page.getByRole("img", { name: "Current icon" })).toBeVisible();
  });
});
