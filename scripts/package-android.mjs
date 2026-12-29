import {readFileSync,copyFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const variant=process.argv[2]
if(!['preview','release'].includes(variant))throw Error('Escolha preview ou release')
const root='android/app/build/outputs/apk/'+variant+'/'
const meta=JSON.parse(readFileSync(root+'output-metadata.json'))
const [apk]=meta.elements
const source=root+apk.outputFile
const bin=process.env.ANDROID_HOME+'/build-tools/35.0.0/'
const cert=execFileSync(bin+'apksigner',['verify','--print-certs',source],{encoding:'utf8'})
const fingerprint=cert.match(/certificate SHA-256 digest: ([a-f0-9]+)/)?.[1]
if(!fingerprint||meta.applicationId!=='com.cosmicjon.factoryfactor'+(variant==='preview'?'.preview':''))throw Error('Assinatura ou identificador inválido')
if(variant==='release'&&fingerprint!==process.env.FF_CERT_SHA256)throw Error('Confira o certificado de distribuição')
const bytes=readFileSync(source)
const sha256=createHash('sha256').update(bytes).digest('hex')
const filename='FactoryFactor-'+apk.versionName+'-'+variant+'.apk'
const notes=variant==='preview'?'Teste com assinatura de desenvolvimento. Progresso separado do aplicativo oficial.':process.env.FF_RELEASE_NOTES
if(!notes)throw Error('Informe FF_RELEASE_NOTES')
mkdirSync('dist/android',{recursive:true})
copyFileSync(source,'dist/android/'+filename)
writeFileSync('dist/android/latest.json',JSON.stringify({version:apk.versionName+' · '+variant,code:apk.versionCode,url:filename,bytes:bytes.length,sha256,fingerprint,notes},null,2))
console.log(filename,sha256)
