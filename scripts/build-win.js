const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';
const npxCmd = isWin ? 'npx.cmd' : 'npx';

console.log('🚀 Starting Production Windows Setup Installer (.exe) build for Stockly...');

// 1. Clean stale Vite assets & build React frontend
const publicAssetsDir = path.join(rootDir, 'public', 'assets');
if (fs.existsSync(publicAssetsDir)) {
  for (const f of fs.readdirSync(publicAssetsDir)) {
    try { fs.unlinkSync(path.join(publicAssetsDir, f)); } catch {}
  }
}

console.log('📦 Building React frontend with Vite...');
execSync(`${npmCmd} run build`, { cwd: rootDir, stdio: 'inherit' });

// 2. Package Electron unpacked runtime (release/win-unpacked)
console.log('🔨 Packaging Electron runtime with electron-builder (--win dir --x64)...');
execSync(`${npxCmd} electron-builder --win dir --x64`, { cwd: rootDir, stdio: 'inherit' });

// 3. Compile Professional Windows Installation Wizard with Inno Setup 6
const isccCandidates = [
  'C:\\Users\\odedr\\AppData\\Local\\Programs\\Inno Setup 6\\ISCC.exe',
  'C:\\Program Files (x86)\\Inno Setup 6\\ISCC.exe',
  'C:\\Program Files\\Inno Setup 6\\ISCC.exe'
];
const isccPath = isccCandidates.find(p => fs.existsSync(p));
if (!isccPath) {
  throw new Error('Inno Setup 6 (ISCC.exe) not found. Please install Inno Setup 6.');
}

const issPath = path.join(rootDir, 'build', 'StocklyInstaller.iss');
console.log('🧙 Compiling Inno Setup Windows Installation Wizard...');
execSync(`"${isccPath}" "${issPath}"`, { cwd: rootDir, stdio: 'inherit' });

// 4. Synchronize Release-Package and windows-installer output folders
const releaseDir = path.join(rootDir, 'release');
const installerDir = path.join(rootDir, 'windows-installer');
const packageDir = path.join(rootDir, 'Release-Package');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const item of fs.readdirSync(src)) {
    const s = path.join(src, item);
    const d = path.join(dest, item);
    try {
      if (fs.lstatSync(s).isDirectory()) copyDir(s, d);
      else fs.copyFileSync(s, d);
    } catch {}
  }
}

for (const dir of [installerDir, packageDir]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

const setupExeSrc = path.join(releaseDir, 'Stockly-Setup.exe');
if (!fs.existsSync(setupExeSrc)) {
  throw new Error(`Expected installer not found at ${setupExeSrc}`);
}

const destInstaller = path.join(installerDir, 'Stockly-Setup.exe');
const destPackage = path.join(packageDir, 'Stockly-Setup.exe');
fs.copyFileSync(setupExeSrc, destInstaller);
fs.copyFileSync(setupExeSrc, destPackage);

// Sync APK and config folders
const apkFileSrc = path.join(rootDir, 'APK', 'Stockly.apk');
if (fs.existsSync(apkFileSrc)) {
  fs.copyFileSync(apkFileSrc, path.join(installerDir, 'Stockly.apk'));
  fs.copyFileSync(apkFileSrc, path.join(packageDir, 'Stockly.apk'));
}
copyDir(path.join(rootDir, 'APK'), path.join(installerDir, 'APK'));
copyDir(path.join(rootDir, 'APK'), path.join(packageDir, 'APK'));
copyDir(path.join(rootDir, 'database-and-config'), path.join(installerDir, 'database-and-config'));
copyDir(path.join(rootDir, 'database-and-config'), path.join(packageDir, 'database-and-config'));

const stats = fs.statSync(destPackage);
console.log('\n=============================================');
console.log('🎉 PRODUCTION WINDOWS INSTALLER BUILD COMPLETE:');
console.log(`- Installer EXE : ${destPackage} (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
console.log(`- Mirror EXE    : ${destInstaller}`);
console.log(`- Android APK   : ${path.join(packageDir, 'Stockly.apk')}`);
console.log('=============================================\n');
