import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

test('metadata.json and index.html are synchronized and complete', () => {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8'));
  assert.equal(meta.name, 'Clockwork Sanctum');
  assert.ok(meta.description.length > 20);
  assert.ok(Array.isArray(meta.requestFramePermissions));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes(`<title>${meta.name}</title>`));
  assert.ok(html.includes(meta.description));
  assert.ok(html.includes('id="game-canvas"'));
  assert.ok(html.includes('id="hud-root"'));
});

test('all engine scripts exist in public/ and welcome sprites point to gstatic', () => {
  const required = [
    'public/lib/three.min.js',
    'public/js/config.js',
    'public/js/levels.js',
    'public/js/textures.js',
    'public/js/world.js',
    'public/js/contraptions.js',
    'public/js/units.js',
    'public/js/vfx-post.js',
    'public/js/audio.js',
    'public/js/simulation.js',
    'public/js/hud.js',
    'public/js/main.js',
  ];
  for (const rel of required) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing ${rel}`);
    assert.ok(fs.statSync(full).size > 100, `Empty ${rel}`);
  }
  const hud = fs.readFileSync(path.join(ROOT, 'public/js/hud.js'), 'utf8');
  const welcomeSprites = [
    'logo_crest.png',
    'btn_play.png',
    'btn_islands.png',
    'mascot_warrior.png',
    'mascot_rogue.png',
    'mascot_mage.png',
    'cube_music.png',
    'cube_stars.png',
    'cube_guide.png',
    'cube_gear.png',
  ];
  for (const sprite of welcomeSprites) {
    assert.ok(
      hud.includes(`https://www.gstatic.com/aistudio/starter-apps/clockwork-sanctum/welcome/${sprite}`),
      `Missing gstatic URL for ${sprite}`
    );
  }
});
