const { chromium } = require('playwright');
const path = require('path');
const { spawn } = require('child_process');

async function runTests() {
    const port = 3457;
    let serverProcess = null;

    // Start the server
    console.log('Starting server...');
    serverProcess = spawn('node', ['server.js'], {
        cwd: path.join(__dirname),
        env: { ...process.env, PORT: port },
        stdio: ['pipe', 'pipe', 'pipe']
    });

    // Wait for server to start
    await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            reject(new Error('Server startup timeout'));
        }, 10000);

        serverProcess.stdout.on('data', (data) => {
            const output = data.toString().trim();
            console.log(`Server: ${output}`);
            if (output.includes('Servidor corriendo')) {
                clearTimeout(timeout);
                resolve();
            }
        });

        serverProcess.stderr.on('data', (data) => {
            console.error(`Server error: ${data.toString().trim()}`);
        });

        serverProcess.on('error', (err) => {
            clearTimeout(timeout);
            reject(err);
        });
    });

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    const errors = [];

    // Listen for console errors
    page.on('console', msg => {
        if (msg.type() === 'error') {
            const text = msg.text();
            // Ignore some common non-critical errors
            if (!text.includes('favicon') && !text.includes('404')) {
                errors.push(`Console error: ${text}`);
            }
        }
    });

    page.on('pageerror', error => {
        errors.push(`Page error: ${error.message}`);
    });

    try {
        // Test 1: Load main page
        console.log('\nTest 1: Loading main page...');
        await page.goto(`http://localhost:${port}`, { waitUntil: 'networkidle', timeout: 10000 });
        const title = await page.title();
        console.log(`  Title: ${title}`);

        // Test 2: Check form elements exist
        console.log('Test 2: Checking form elements...');
        const url1Input = await page.$('#url1');
        const url2Input = await page.$('#url2');
        const generateBtn = await page.$('.btn-generate');

        if (!url1Input) errors.push('URL1 input not found');
        if (!url2Input) errors.push('URL2 input not found');
        if (!generateBtn) errors.push('Generate button not found');
        console.log('  Form elements found');

        // Test 3: Create a shortened URL
        console.log('Test 3: Creating shortened URL...');
        await page.fill('#url1', 'https://example.com/page1');
        await page.fill('#url2', 'https://example.com/page2');
        
        // Listen for the modal to appear
        const modalPromise = page.waitForSelector('#resultModal.active', { timeout: 10000 });
        await page.click('.btn-generate');
        
        let resultUrl = '';
        try {
            await modalPromise;
            resultUrl = await page.$eval('#resultUrl', el => el.textContent);
            console.log(`  Generated URL: ${resultUrl}`);
            
            // Close the modal before proceeding
            await page.click('.btn-close');
            await page.waitForTimeout(300);
        } catch (modalError) {
            // Check if there's an error toast or other indication
            const toast = await page.$('.toast.show');
            if (toast) {
                const toastText = await toast.textContent();
                errors.push(`Form submission error: ${toastText}`);
            } else {
                errors.push(`Modal didn't appear: ${modalError.message}`);
            }
        }

        // Test 4: Check tabs functionality
        console.log('Test 4: Testing tabs...');
        await page.click('.tab-btn:nth-child(2)'); // Click "Mis Enlaces" tab
        await page.waitForTimeout(500);

        const linksList = await page.$('.links-list.active');
        if (!linksList) {
            errors.push('Links list tab not working');
        } else {
            console.log('  Tabs working correctly');
        }

        // Test 5: Verify API endpoint works
        console.log('Test 5: Testing API endpoints...');
        const apiResponse = await page.evaluate(async () => {
            try {
                const response = await fetch('/api/links');
                return { status: response.status, ok: response.ok };
            } catch (e) {
                return { error: e.message };
            }
        });
        
        if (apiResponse.error) {
            errors.push(`API error: ${apiResponse.error}`);
        } else {
            console.log('  API responding correctly');
        }

        // Report results
        console.log('\n=== Test Results ===');
        if (errors.length === 0) {
            console.log('✅ All tests passed!');
        } else {
            console.log('❌ Tests failed:');
            errors.forEach(err => console.log(`  - ${err}`));
        }

    } catch (error) {
        console.error('Test error:', error.message);
        errors.push(error.message);
    } finally {
        await browser.close();
        if (serverProcess) {
            serverProcess.kill();
        }
    }

    return errors.length === 0;
}

runTests().then(success => {
    process.exit(success ? 0 : 1);
});
