// 21 Dec 2026 (Andy: "so long as its easy to switch on or back to the main version, spacing on tv screen needs to be considered").
// A versioned set shows one card per version across the full width (TV with no coach buttons), and one tap
// switches every swimmer on the set back to the version as written, and back again.
const assert=require('assert'),fs=require('fs');
const src=fs.readFileSync(__dirname+'/../engines/board.js','utf8'),css=fs.readFileSync(__dirname+'/../engines/board.css','utf8');
assert(/function versionGrid\(session,item,tv\)/.test(src),'versions laid out as a grid of cards');
assert(/As written/.test(src),'the base set is its own card');
assert(/\$\{tv\?'':versionsBtn\(session,item\)\}/.test(src),'TV gets no coach buttons');
assert(/data-msos-versions-all/.test(src)&&/All as written/.test(src)&&/Split…/.test(src),'one-tap back to the set as written; Split… to split it (29 Dec 2026: written set is the default)');
assert(/V\.setChoice\(session,item,'\*',btn\.dataset\.on==='1'\)/.test(src),'the switch writes through the versions owner');
assert(/name\(a,pool\)/.test(src.slice(src.indexOf('function versionGrid'))),'unique deck names on the version cards');
assert(/\.msos-version-grid\.tv\{grid-template-columns:repeat\(auto-fit,minmax\(250px,1fr\)\)/.test(css),'six versions fit across a 1920 TV');
console.log('EVENT_VERSIONS_BOARD_PASS');
