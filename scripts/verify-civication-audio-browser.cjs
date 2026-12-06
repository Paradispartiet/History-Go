const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium, webkit } = require('playwright');

const origin = 'http://127.0.0.1:4174';
const panel = '#civiLifestoryPanel';

async function verify(engine) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await page.addInitScript(() => {
      window.spokenLines = [];
      window.spokenVoices = [];
      Object.defineProperty(window, 'speechSynthesis', { value: {
        getVoices: () => [
          { voiceURI: 'nb-first', lang: 'nb-NO', name: 'Bokmål', localService: true },
          { voiceURI: 'nn-second', lang: 'nn-NO', name: 'Nynorsk', localService: true },
          { voiceURI: 'en-third', lang: 'en-GB', name: 'English', localService: true }
        ],
        speak(line) {
          window.spokenLines.push(line.text);
          window.spokenVoices.push(line.voice?.voiceURI);
          setTimeout(() => line.onend?.(), 0);
        },
        cancel() {}
      }});
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      window.SpeechRecognition = class {
        start() {
          this.onstart?.();
          setTimeout(() => {
            this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'A' }], { isFinal: true })] });
            this.onend?.();
          }, 0);
        }
        stop() {}
        abort() {}
      };
      window.webkitSpeechRecognition = window.SpeechRecognition;
    });

    await page.goto(origin + '/Civication.html', { timeout: 60000 });
    const choices = page.locator(panel + ' [data-lifestory-choice]');
    await choices.first().waitFor({ timeout: 60000 });
    const sizes = await choices.evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().height));
    assert.ok(sizes.every(height => height >= 44), 'Story choices have touch-sized controls');

    const narrator = page.locator(panel + ' [data-lifestory-narrator-voice]');
    await narrator.waitFor();
    assert.deepEqual(await narrator.locator('option').evaluateAll(options => options.map(option => option.value)),
      ['', 'nb-first', 'nn-second']);
    await narrator.selectOption('nn-second');
    await page.reload({ timeout: 60000 });
    await narrator.waitFor();
    assert.equal(await narrator.inputValue(), 'nn-second', 'The narrator voice survives a reload');

    await page.locator(panel + ' [data-lifestory-audio-toggle]').click();
    await page.waitForFunction(() => window.spokenLines.some(line => /^Alternativ A\b/.test(line)));
    assert.equal(await page.evaluate(() => {
      const firstChoice = window.spokenLines.findIndex(line => /^Alternativ A\b/.test(line));
      return window.spokenVoices[firstChoice];
    }), 'nn-second', 'The selected narrator voice reads the choices');
    await page.locator(panel + ' [data-lifestory-voice]').click();
    await page.locator(panel + ' .civi-lifestory-konsekvens').waitFor();
  } finally {
    await browser.close();
  }
}

async function main() {
  const server = spawn('python3', ['-m', 'http.server', '4174', '--bind', '127.0.0.1'], { stdio: 'ignore' });
  try {
    const deadline = Date.now() + 15000;
    while (true) {
      try { if ((await fetch(origin + '/Civication.html')).ok) break; } catch {}
      if (Date.now() >= deadline) throw new Error('Civication test server did not start');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await Promise.all([verify(chromium), verify(webkit)]);
  } finally {
    server.kill('SIGTERM');
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
