import { chromium } from 'patchright';

async function check() {
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto('http://localhost:5174/');
    await page.waitForTimeout(1000);

    // Get color of pixel at (100, 100) on canvas
    const bgData = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 10;
        canvas.height = 10;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
        ctx.fillRect(0, 0, 10, 10);
        return ctx.getImageData(0, 0, 1, 1).data;
    });

    console.log('Pixel RGB of background:', Array.from(bgData));
    await browser.close();
}

check();