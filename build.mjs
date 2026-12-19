import {build} from 'esbuild'
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs'
const font='node_modules/@fontsource-variable/onest/'
for(const subset of ['latin','cyrillic'])copyFileSync(font+'files/onest-'+subset+'-wght-normal.woff2','public/'+subset+'.woff2')
await build({entryPoints:['src/index.jsx'],bundle:true,external:['/*.woff2','/*.svg'],jsx:'automatic',minify:true,legalComments:'eof',outfile:'public/app.js',target:['es2021'],define:{'process.env.NODE_ENV':'"production"'}})
const licenses=['@fontsource-variable/onest','@phosphor-icons/react','react','react-dom','scheduler']
await build({entryPoints:['src/verify.mjs'],bundle:true,platform:'node',format:'esm',outfile:'verify.mjs',target:'node22',minify:true})
writeFileSync('LICENSES.txt',licenses.map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8')).join('\n\n')+'\n\njose\n'+readFileSync('node_modules/jose/LICENSE.md','utf8'))
