import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  FOOTER_IMAGE_SCALE,
  FOOTER_IMAGE_SIZE,
  TIME_OF_DAY_CONFIG,
  TIME_OF_DAY_ORDER,
  projectCoverBottomPoint,
} from "../time-of-day";
import {
  SIGA_WRITTEN_STROKES,
  computeWrittenDockTransform,
} from "../SigaWrittenLogo";
import {
  BENTO_CAPABILITIES,
  IMPACT_STATS,
  MENTION_SHOWCASE,
  PILLAR_CHAPTERS,
  ROLE_MODULES,
  SPONSORS,
} from "../siga-landing-data";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

test("TIME_OF_DAY_CONFIG defines Amanecer, Día, Tarde, and Noche with valid shader uniforms", () => {
  assert.deepEqual(TIME_OF_DAY_ORDER, ["amanecer", "dia", "tarde", "noche"]);

  for (const tod of TIME_OF_DAY_ORDER) {
    const cfg = TIME_OF_DAY_CONFIG[tod];
    assert.ok(cfg, `Missing config for ${tod}`);
    assert.equal(cfg.id, tod);
    assert.match(cfg.carouselBg, /^#[0-9a-fA-F]{6}$/);

    const vec3s = [
      cfg.shader.skyTop,
      cfg.shader.skyMid,
      cfg.shader.skyHorizon,
      cfg.shader.cloudLit,
      cfg.shader.cloudShadow,
      cfg.shader.sunColor,
    ];
    for (const v of vec3s) {
      assert.equal(v.length, 3);
      for (const ch of v) {
        assert.ok(ch >= 0 && ch <= 1, `Channel out of [0,1] in ${tod}: ${ch}`);
      }
    }

    assert.ok(cfg.shader.starIntensity >= 0 && cfg.shader.starIntensity <= 1);
    assert.ok(cfg.footer.nightLightsOpacity >= 0 && cfg.footer.nightLightsOpacity <= 1);
  }

  assert.equal(TIME_OF_DAY_CONFIG.noche.isDarkSurface, true);
  assert.equal(TIME_OF_DAY_CONFIG.noche.footer.fireflies, true);
  assert.equal(TIME_OF_DAY_CONFIG.dia.isDarkSurface, false);
  assert.equal(TIME_OF_DAY_CONFIG.dia.footer.nightLightsOpacity, 0);
});

test("Ciudad Guayana footer artwork and all mention gallery images exist in public/", () => {
  const requiredAssets = [
    "/images/institucion/ciudad-guayana-footer.jpg",
    "/images/institucion/logotipo.webp",
    ...MENTION_SHOWCASE.flatMap((m) => m.gallery.map((g) => g.src)),
    ...SPONSORS.map((s) => s.cardLogoSrc),
  ];

  for (const assetUrl of requiredAssets) {
    const diskPath = path.join(PUBLIC_DIR, assetUrl.replace(/^\//, ""));
    assert.ok(
      fs.existsSync(diskPath),
      `Expected landing asset to exist on disk: ${assetUrl}`
    );
  }
});

test("Landing copy stays free of technical infrastructure jargon and preserves all roles & sponsors", () => {
  assert.equal(ROLE_MODULES.length, 5);
  assert.equal(MENTION_SHOWCASE.length, 3);
  assert.equal(PILLAR_CHAPTERS.length, 3);
  assert.equal(IMPACT_STATS.length, 3);
  assert.equal(BENTO_CAPABILITIES.length, 6);
  assert.ok(SPONSORS.length >= 6);

  const forbidden = /\b(Supabase|PostgREST|HMAC|section_schedules|\.sql|RPC)\b/i;

  const userFacingStrings = [
    ...ROLE_MODULES.flatMap((r) => [r.label, r.eyebrow, r.title, r.summary, ...r.features]),
    ...MENTION_SHOWCASE.flatMap((m) => [m.label, m.tagline, m.description, m.space, ...m.highlights]),
    ...BENTO_CAPABILITIES.flatMap((b) => [b.eyebrow, b.title, b.description, ...b.chips]),
    ...PILLAR_CHAPTERS.flatMap((p) => [p.word, p.subtitle, p.orbLabel]),
    ...IMPACT_STATS.flatMap((s) => [s.label, s.caption]),
  ];

  for (const text of userFacingStrings) {
    assert.equal(
      forbidden.test(text),
      false,
      `Forbidden technical term detected in landing copy: "${text}"`
    );
  }
});

test("projectCoverBottomPoint aligns landmarks across desktop and mobile aspect ratios", () => {
  assert.equal(FOOTER_IMAGE_SIZE.width, 1344);
  assert.equal(FOOTER_IMAGE_SIZE.height, 756);

  // Exact 16:9 container with zoom=1 should map 1:1
  const exact = projectCoverBottomPoint(0.5, 0.5, 1344, 756, { zoom: 1 });
  assert.equal(Math.round(exact.x), 672);
  assert.equal(Math.round(exact.y), 378);
  assert.equal(exact.visible, true);

  // Wide desktop (1440x690): coverScale = 1440/1344, drawH = 810, top 120px cropped (bottom-anchored)
  const pylonDesktop = projectCoverBottomPoint(0.514, 0.436, 1440, 690);
  assert.equal(pylonDesktop.visible, true);
  // Raw y = (690 - 810) + 0.436 * 810 = 233.16; scaled by 1.03 around cy=345 -> ~229.8
  assert.ok(
    Math.abs(pylonDesktop.y - 229.8) < 2,
    `Expected desktop pylon beacon y near 230px, got ${pylonDesktop.y}`
  );

  // Mobile portrait (375x600): coverScale = 600/756, drawW = 1066.67, centered horizontally
  // Far-right Puerto Ordaz skyline (ix=0.928) is cropped offscreen and should be culled
  const skylineMobile = projectCoverBottomPoint(0.928, 0.495, 375, 600, {
    margin: 24,
  });
  assert.equal(skylineMobile.visible, false);

  // Center-left Puente Orinoquia pylon (ix=0.514) remains visible near center on mobile
  const pylonMobile = projectCoverBottomPoint(0.514, 0.436, 375, 600);
  assert.equal(pylonMobile.visible, true);
  assert.ok(pylonMobile.x > 160 && pylonMobile.x < 235);

  // Parallax offset shifts projected point identically to the image wrapper
  const shifted = projectCoverBottomPoint(0.514, 0.436, 1440, 690, {
    zoom: FOOTER_IMAGE_SCALE,
    parallaxX: -4.5,
    parallaxY: 2.25,
  });
  assert.ok(Math.abs(shifted.x - (pylonDesktop.x - 4.5)) < 1e-6);
  assert.ok(Math.abs(shifted.y - (pylonDesktop.y + 2.25)) < 1e-6);
});

test("SigaWrittenLogo defines 8 calligraphic strokes and computes exact header dock transform", () => {
  assert.equal(SIGA_WRITTEN_STROKES.length, 8);
  assert.deepEqual(
    SIGA_WRITTEN_STROKES.map((s) => s.id),
    ["S", "I-top", "I-stem", "I-base", "G", "A-peak", "A-bar", "flourish"]
  );

  for (const stroke of SIGA_WRITTEN_STROKES) {
    assert.ok(stroke.d.trim().startsWith("M "), `Expected valid SVG path on ${stroke.id}`);
    assert.ok(stroke.duration > 0, `Expected positive duration on ${stroke.id}`);
    assert.ok(stroke.delay >= 0, `Expected non-negative delay on ${stroke.id}`);
    assert.ok(stroke.strokeWidth > 0, `Expected positive strokeWidth on ${stroke.id}`);
  }

  // Desktop centered header (1440x900, intro 500px wide, header logo 150x58 centered at y=49)
  const desktopDock = computeWrittenDockTransform(1440, 900, 500, {
    left: 720 - 75,
    top: 20,
    width: 150,
    height: 58,
  });
  assert.equal(desktopDock.dx, 0);
  assert.equal(desktopDock.dy, 49 - 450);
  assert.ok(Math.abs(desktopDock.scale - 0.3) < 1e-6);

  // Mobile centered header (375x812, intro 270px wide, header logo 132x51 centered at y=45.5)
  const mobileDock = computeWrittenDockTransform(375, 812, 270, {
    left: (375 - 132) / 2,
    top: 20,
    width: 132,
    height: 51,
  });
  assert.ok(Math.abs(mobileDock.dx) < 1e-6);
  assert.ok(mobileDock.dy < 0);
  assert.ok(Math.abs(mobileDock.scale - 132 / 270) < 1e-6);
});
