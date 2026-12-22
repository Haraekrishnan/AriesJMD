const test=require('node:test'),assert=require('node:assert/strict');
const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const code=require('esbuild').buildSync({entryPoints:['src/components/decorations/DecorationProvider.tsx'],platform:'node',format:'cjs',write:false}).outputFiles[0].text;
const m={exports:{}};
let activeTheme;
new Function('module','exports','require',code)(m,m.exports,id=>{
  if(id.endsWith('decoration-provider'))return {useDecorations:()=>({activeTheme})};
  if(id.endsWith('.css'))return {};
  return require(id);
});
const {DecorationProvider,SeasonalGreeting}=m.exports;
for(const [key,label] of Object.entries({christmas:'Merry Christmas',diwali:'Happy Diwali','new-year':'Happy New Year',onam:'Happy Onam',none:'',unknown:''})){
  test('seasonal display '+key,()=>{
    activeTheme=key;
    const header=renderToStaticMarkup(React.createElement(SeasonalGreeting));
    const footer=renderToStaticMarkup(React.createElement(DecorationProvider));
    if(!label)return assert.equal(header+footer,'');
    assert.ok(header.includes(label));
    assert.ok(footer.includes('Pause decorations'));
    assert.ok(footer.includes('data-season="'+key+'"'));
  });
}
