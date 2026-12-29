import {build} from 'esbuild'
await build({entryPoints:['server/edge.ts'],bundle:true,platform:'browser',format:'esm',target:'es2022',
 outfile:'supabase/functions/ff-rank/index.ts',external:['npm:*'],
 alias:{'@supabase/supabase-js':'npm:@supabase/supabase-js@2.57.4'},legalComments:'none'})
