const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const distDir = path.join(__dirname, 'dist');

console.log('🔨 Building project for deployment...\n');

// Clean and create dist directory
if (fs.existsSync(distDir)) {
    console.log('🗑️  Cleaning existing dist directory...');
    fs.rmSync(distDir, { recursive: true, force: true });
}

fs.mkdirSync(distDir);
console.log('📁 Created dist directory');

// Copy source files
console.log('📦 Copying source files...');

const filesToCopy = [
    'server.js',
    'package.json',
    'database.json'
];

const dirsToCopy = [
    'public'
];

// Copy individual files
filesToCopy.forEach(file => {
    const src = path.join(__dirname, file);
    const dest = path.join(distDir, file);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, dest);
        console.log(`  ✅ ${file}`);
    }
});

// Copy directories
dirsToCopy.forEach(dir => {
    const src = path.join(__dirname, dir);
    const dest = path.join(distDir, dir);
    if (fs.existsSync(src)) {
        copyDirectory(src, dest);
        console.log(`  ✅ ${dir}/`);
    }
});

// Create uploads directory
fs.mkdirSync(path.join(distDir, 'public', 'uploads'), { recursive: true });

// Install dependencies in dist
console.log('\n📥 Installing dependencies in dist...');
try {
    execSync('cd dist && npm install --production', { 
        stdio: 'inherit',
        cwd: __dirname
    });
    console.log('✅ Dependencies installed\n');
} catch (error) {
    console.error('❌ Failed to install dependencies:', error.message);
    process.exit(1);
}

console.log('✨ Build complete! Deploy the "dist" folder.\n');

// Helper function to copy directories
function copyDirectory(src, dest) {
    if (!fs.existsSync(dest)) {
        fs.mkdirSync(dest, { recursive: true });
    }

    const entries = fs.readdirSync(src);

    entries.forEach(entry => {
        const srcPath = path.join(src, entry);
        const destPath = path.join(dest, entry);
        const stat = fs.statSync(srcPath);

        if (stat.isDirectory()) {
            copyDirectory(srcPath, destPath);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    });
}
