import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

const properties = JSON.parse(readFileSync(new URL("../data/properties.json", import.meta.url), "utf8"));
const expectedCounts = {
  Beach: 10,
  Hills: 12,
  International: 16,
  Kingdom: 10,
  Peace: 8,
  Wildlife: 8,
};

test("includes every published category with unique property routes and local images", () => {
  assert.equal(properties.length, 64);
  assert.deepEqual(
    Object.fromEntries(Object.keys(expectedCounts).map((category) => [
      category,
      properties.filter((property) => property.category === category).length,
    ])),
    expectedCounts,
  );

  const ids = properties.map((property) => property.id);
  assert.equal(new Set(ids).size, properties.length);

  for (const property of properties) {
    assert.match(property.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(property.name.trim());
    assert.ok(property.location.trim());
    assert.ok(property.description.trim());
    assert.ok(property.sourcePage.startsWith("https://epsilonclubs.com/"));
    assert.match(property.image, /^assets\/properties\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/);
    const imagePath = fileURLToPath(new URL(`../${property.image}`, import.meta.url));
    assert.ok(existsSync(imagePath), `Missing local photo for ${property.name}`);
    assert.ok(statSync(imagePath).size > 1024, `Invalid local photo for ${property.name}`);
    assert.ok(Array.isArray(property.features));
  }
});

test("does not repeat the source listing's incorrect location in the Valley View description", () => {
  const property = properties.find((item) => item.id === "valley-view-resort-mahabaleshwar");
  assert.match(property.description, /valleys and misty hills/i);
  assert.doesNotMatch(property.description, /Munnar/);
});
