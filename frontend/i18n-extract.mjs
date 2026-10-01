import ts from './node_modules/typescript/lib/typescript.js';
import fs from 'node:fs';
import path from 'node:path';
const rows=new Map();
const vi=/[À-ỹĐđ]/;
function walk(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,item.name);if(item.isDirectory()){if(item.name!=='test')walk(p);continue;}if(!/\.(tsx|ts)$/.test(p)||p.includes('types'))continue;const src=fs.readFileSync(p,'utf8');const sf=ts.createSourceFile(p,src,ts.ScriptTarget.Latest,true,p.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);function visit(n){let s;if(ts.isJsxText(n))s=n.text.replace(/\s+/g,' ').trim();else if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))s=n.text;else if(ts.isTemplateExpression(n)){s=n.head.text;n.templateSpans.forEach((span,i)=>{s+='{'+i+'}'+span.literal.text;});}if(s&&vi.test(s)&&!s.includes('.tco-calc')&&!s.includes('{ display:')&&!s.includes('\n        .')){if(!rows.has(s))rows.set(s,[]);rows.get(s).push(p);if(ts.isTemplateExpression(n))return;}ts.forEachChild(n,visit);}visit(sf);}}
walk('src');fs.writeFileSync('i18n-strings.json',JSON.stringify([...rows.keys()],null,2)); console.log([...rows.keys()].map((s,i)=>`${i}: ${s}`).join('\n'));
