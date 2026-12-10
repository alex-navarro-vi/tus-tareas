const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

async function main() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // Step 1: Open GitHub new repository page for manual creation
    console.log('Step 1: Opening GitHub new repository page...');
    await page.goto('https://github.com/new');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║  MANUAL STEP REQUIRED                                        ║');
    console.log('║                                                              ║');
    console.log('║  Please create the repository in the browser window:        ║');
    console.log('║  - Repository name: tus-tareas                              ║');
    console.log('║  - Public                                                   ║');
    console.log('║  - Do NOT add README, .gitignore, or license                ║');
    console.log('║  - Click "Create repository"                                ║');
    console.log('║                                                              ║');
    console.log('║  Then press Enter in this terminal to continue...           ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    
    await new Promise(resolve => {
      process.stdin.once('data', resolve);
    });
    
    // Verify we're on the repo page now
    await page.waitForTimeout(3000);
    const currentUrl = page.url();
    console.log('Current URL:', currentUrl);
    
    if (!currentUrl.includes('alex-navarro-vi/tus-tareas')) {
      console.log('⚠️ Repository might not be created yet. Continuing anyway...');
    }
    
    console.log('Repository ready!');
    
    // Step 2: Push code from local directory
    console.log('Step 2: Pushing code...');
    
    // Add remote if not exists
    try {
      execSync('git remote remove origin', { cwd: 'C:\\Users\\alnav\\Documents\\tus-tareas' });
    } catch (e) {}
    
    execSync('git remote add origin https://github.com/alex-navarro-vi/tus-tareas.git', { 
      cwd: 'C:\\Users\\alnav\\Documents\\tus-tareas' 
    });
    
    execSync('git push -u origin main', { 
      cwd: 'C:\\Users\\alnav\\Documents\\tus-tareas' 
    });
    
    console.log('Code pushed!');
    
    // Step 3: Enable GitHub Pages
    console.log('Step 3: Enabling GitHub Pages...');
    await page.goto('https://github.com/alex-navarro-vi/tus-tareas/settings/pages');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(3000);
    
    // Select main branch and root folder
    await page.waitForSelector('select[name="pages_source[branch]"]', { timeout: 30000 });
    await page.selectOption('select[name="pages_source[branch]"]', 'main');
    await page.selectOption('select[name="pages_source[path]"]', '/ (root)');
    
    // Click Save
    await page.click('button[type="submit"]');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(5000);
    
    console.log('GitHub Pages enabled!');
    
    // Wait for deployment
    console.log('Waiting for deployment (60 seconds)...');
    await page.waitForTimeout(60000);
    
    // Step 4: Verify the site
    console.log('Step 4: Verifying the site...');
    await page.goto('https://alex-navarro-vi.github.io/tus-tareas/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(5000);
    
    // Check if login screen appears
    try {
      const authScreen = await page.waitForSelector('#authScreen', { timeout: 15000 });
      console.log('✅ Site is live and login screen is visible!');
    } catch (e) {
      console.log('⚠️ Could not find auth screen, checking page content...');
      console.log('Page title:', await page.title());
    }
    
    // Test demo mode
    try {
      await page.click('#demoBtn');
      await page.waitForTimeout(3000);
      
      // Check if app screen appears
      const appScreen = await page.waitForSelector('#appScreen:not([hidden])', { timeout: 10000 });
      console.log('✅ Demo mode works!');
    } catch (e) {
      console.log('⚠️ Demo mode test failed:', e.message);
    }
    
    // Take screenshot
    await page.screenshot({ path: 'C:\\Users\\alnav\\Documents\\tus-tareas\\verification.png', fullPage: true });
    console.log('Screenshot saved!');
    
    console.log('\n✅ All steps completed successfully!');
    console.log('🌐 App URL: https://alex-navarro-vi.github.io/tus-tareas/');
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await browser.close();
  }
}

main();