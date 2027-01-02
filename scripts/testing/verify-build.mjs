import {assertShellBudget} from "../preprod-media.mjs";
import {readFile,access,readdir} from 'node:fs/promises';
const preprod=process.argv[2]==='pre-prod',root=preprod?'dist-preprod':'dist';
const exists=async p=>{try{await access(p);return true;}catch{return false;}};
for(const path of ['admin/testing/index.html','assets/booking-e2e.js'])if(await exists(root+'/'+path)!==preprod)throw Error('TEST_CONSOLE_BUILD_SCOPE');
if(preprod){
  const release=JSON.parse(await readFile(root+'/website-release.json','utf8'));
  if(!release.emulators){
    if(release.mediaStorage!=='firebase')throw Error('PREPROD_MEDIA_OFFLOAD_REQUIRED');
    await assertShellBudget(root);
  }
}
await access(root + "/assets/studio-controls.css");
await access(root + "/assets/studio-motion.css");
await access(root + "/assets/studio-layout.css");
for (const route of ["admin", "admin/modules/bookings", "admin/modules/website", "book"]) {
  const html = await readFile(root + "/" + route + "/index.html", "utf8");
  const layout = html.indexOf("/assets/studio-layout.css");
  const motion = html.indexOf("/assets/studio-motion.css");
  const controls = html.indexOf("/assets/studio-controls.css");
  const base = html.indexOf("/assets/material.css");
  if (route === "book" ? controls !== -1 || motion !== -1 || layout !== -1 : base === -1 || controls <= base || motion <= controls || layout <= motion)
    throw Error("STUDIO_CONTROL_SCOPE " + route);
}
const sampleChunks=(await readdir(root+'/assets/chunks')).filter(name=>/^sample-studio-.*\.js$/.test(name));
if(sampleChunks.length!==Number(preprod))throw Error("SAMPLE_STUDIO_BUILD_SCOPE");
if(!preprod){
  for(const dir of ['assets','assets/chunks'])for(const f of await readdir(root+'/'+dir))if(f.endsWith('.js')){const s=await readFile(root+'/'+dir+'/'+f,'utf8');if(/aroha-e2e-recovery-v1|Internal E2E |TEST_ACCOUNT_ACTIVE_LIMIT_HEADROOM|Try sample data|sample-host|Mira Shah/.test(s))throw Error('TEST_RUNNER_LEAKED_TO_PRODUCTION');}
}
console.log('Verified '+(preprod?'preprod test console presence':'production test console exclusion')+'.');
