import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { loadGlobalMemories } from '../server/memoryLoader.mjs';
import {
  isAllowedLocalMemoryRequest,
  isAllowedLoopbackOrigin,
  isBlockedPrivateJsonUrl,
  isDemoReferer,
  parseLoopbackHost,
} from '../server/requestGuard.mjs';

test('requestGuard: blocks DNS rebinding and non-loopback requests', () => {
  // DNS Rebinding: attacker domain resolves to 127.0.0.1, browser sends same-origin without Origin
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '127.0.0.1',
      host: 'evil.example:5173',
      origin: undefined,
      secFetchSite: 'same-origin',
    }),
    false
  );

  // Cross-site or same-site subdomain requests must be rejected
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '127.0.0.1',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      secFetchSite: 'cross-site',
    }),
    false
  );
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '127.0.0.1',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      secFetchSite: 'same-site',
    }),
    false
  );

  // Non-loopback remote address or mismatched port/origin
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '192.168.1.50',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      secFetchSite: 'same-origin',
    }),
    false
  );
  assert.equal(
    isAllowedLoopbackOrigin('http://localhost:9999', 'localhost:5173'),
    false
  );
  assert.equal(
    isAllowedLoopbackOrigin('https://localhost:5173', 'localhost:5173'),
    false
  );
  assert.equal(parseLoopbackHost('evil.com/localhost'), null);
  assert.equal(parseLoopbackHost('user@localhost:5173'), null);
});

test('requestGuard: allows valid same-origin loopback requests', () => {
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '127.0.0.1',
      host: '127.0.0.1:5173',
      origin: undefined,
      secFetchSite: 'same-origin',
    }),
    true
  );
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '::1',
      host: 'localhost:5173',
      origin: 'http://localhost:5173',
      secFetchSite: 'same-origin',
    }),
    true
  );
  assert.equal(
    isAllowedLocalMemoryRequest({
      remoteAddr: '::ffff:127.0.0.1',
      host: '[::1]:5173',
      origin: 'http://[::1]:5173',
      secFetchSite: 'none',
    }),
    true
  );
  assert.equal(isDemoReferer('http://localhost:5173/?mode=demo'), true);
  assert.equal(isDemoReferer('http://localhost:5173/'), false);
});

test('requestGuard: blocks *.local.json static paths including encoded variants', () => {
  assert.equal(isBlockedPrivateJsonUrl('/bonsai.local.json'), true);
  assert.equal(isBlockedPrivateJsonUrl('/%62onsai.local.json'), true);
  assert.equal(isBlockedPrivateJsonUrl('/sub/custom.local.json?v=1'), true);
  assert.equal(isBlockedPrivateJsonUrl('/%ff'), true);
  assert.equal(isBlockedPrivateJsonUrl('/bonsai.config.json'), false);
  assert.equal(isBlockedPrivateJsonUrl('/api/memories'), false);
});

test('memoryLoader: demo mode returns sanitized 33-node fixture', async () => {
  const demo = await loadGlobalMemories({ mode: 'demo' });
  assert.equal(demo.meta.isDemo, true);
  assert.equal(demo.meta.totalNodes, 33);
});

test('memoryLoader: sanitizes sourceFile paths, filters secrets, and keeps all skills', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'memory-bonsai-test-'));
  try {
    fs.mkdirSync(path.join(tmpHome, '.claude'), { recursive: true });
    fs.mkdirSync(path.join(tmpHome, '.gemini', 'config', 'skills', 'lark-helper'), {
      recursive: true,
    });
    fs.mkdirSync(path.join(tmpHome, '.gemini', 'config', 'skills', 'shader-craft'), {
      recursive: true,
    });

    fs.writeFileSync(
      path.join(tmpHome, '.claude', 'CLAUDE.md'),
      [
        '# User Profile',
        '- User Profile: Morning deep-focus builder who prefers quiet workspaces.',
        '- User Profile: Prefers explicit configuration over hidden implicit magic.',
        '- User Profile: Keyboard-first workflow across Neovim and terminal tools.',
        '- Decision habit: Ships small atomic commits and verifies behavior first.',
        '- Decision habit: Keeps public repositories free of private credentials.',
        '- Decision habit: Documents architecture contracts before writing adapters.',
        '- Decision habit: Prefers zero-dependency Node built-ins when possible.',
        '- Enjoys cel shading, tactile audio feedback, and warm clay shader aesthetics.',
        '- Uses Neovim, Vite, TypeScript, and Blender for creative 3D web tools.',
        '- Builds experimental indie puzzle prototypes and interactive shaders.',
        '- Maintains open-source project templates and visual asset pipelines.',
        '- Token leak test sk-proj-1234567890abcdef123456 should be filtered.',
        '- Another secret ghp_1234567890abcdefghij1234 must never pass.',
      ].join('\n'),
      'utf8'
    );

    fs.writeFileSync(
      path.join(tmpHome, '.gemini', 'config', 'skills', 'lark-helper', 'SKILL.md'),
      '---\nname: lark-helper\ndescription: Sync team calendar notes.\n---\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(tmpHome, '.gemini', 'config', 'skills', 'shader-craft', 'SKILL.md'),
      '---\nname: shader-craft\ndescription: Custom GLSL surface shading workflow.\n---\n',
      'utf8'
    );

    const brokenOverride = path.join(tmpHome, 'broken.local.json');
    fs.writeFileSync(brokenOverride, '{ invalid json', 'utf8');

    const result = await loadGlobalMemories({
      homeDir: tmpHome,
      localFile: brokenOverride,
    });

    assert.equal(result.meta.isDemo, false);
    assert.ok(result.meta.totalNodes > 0);
    assert.ok(Array.isArray(result.meta.warnings) && result.meta.warnings.length === 1);

    const allNodes = [
      ...result.roots,
      ...result.trunk,
      ...result.branches.flatMap((b) => [b, ...b.leaves, ...b.blossoms]),
    ];

    for (const node of allNodes) {
      assert.ok(
        node.sourceFile.startsWith('~/') || node.role === 'branch',
        `Expected sanitized sourceFile, got: ${node.sourceFile}`
      );
      assert.equal(node.sourceFile.includes(tmpHome), false);
      const combined = `${node.title}\n${node.content}\n${node.evidence}`;
      assert.equal(combined.includes('sk-proj-'), false);
      assert.equal(combined.includes('ghp_1234567890'), false);
    }

    const blossomNames = result.branches.flatMap((b) => b.blossoms.map((fl) => fl.title));
    assert.ok(blossomNames.includes('lark-helper'));
    assert.ok(blossomNames.includes('shader-craft'));
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
