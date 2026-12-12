// Extracted by executing both pinned HTML composition and the R10U study
// resolver, not by assuming that an alias array means a particular action.
// Reference SHA256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServerClinicalContent} from './content.js';
import {R10U_STAGING_RELEASE} from '../content/clinical-release.js';
import {studyOrderVocabulary} from '../clinical/study-order-vocabulary.js';
const expected={
 'VARIX-001':[102,'74fbad6448c944e1d759617087db52c7712cc20b9748331996c53dc400aeb3f5'],
 'RESP-01':[97,'450b2b3fa61a54ba16d7072f48ec274858686b19ba2de9d3b7f0d457dbc3a5ac',['coagulograma urgente e inr','funcion renal','magnesio sérico','placa de tórax','radiografía torácica','radiografía tórax','recuento de leucocitos','recuento de neutrófilos','recuento de plaquetas','rx de tórax','rx tórax'],['función renal e ionograma','hemograma completo','magnesio','perfil renal e ionograma','urea y creatinina','urea, creatinina e ionograma']],
 'RESP-03':[103,'c215171c95566f49a400b55ef6a6c6898628d8d3872fe0571f1ace61561b74ea'],
 'RESP-04':[106,'ace4e4d3367b037bfbc267cc6c3ef08877be5d09ed89692ec0da6184e1c006e2',['funcion renal']],
 'RESP-05':[128,'2225211f7b2eb650dde987f9bc84f5bd6049a4c05301190930ee38c6ca0c1ae2',['funcion renal']],
 'RESP-07':[102,'166a4035fcdae1f2ce1b264db4de5d3a8aa96b36a79f04422db2804f15d4a82c',['gasometria']],
 'CARD-01':[139,'6c27d680937169a11144d054e7567530fd617699e354ff57901be9ffc17f751a'],
 'CARD-03':[126,'f52869891f1eab5ebb7ea453093357045181ab017ba612256841d461027ccd90',['ecografia pulmonar','gasometria']],
 'CARD-08':[117,'72d6927474e68e4cffa0723eede58a063b2fe6fdec8809d9ebfe6994e6354597'],
 'NEUR-01':[117,'cadc4f3b8c8b8e050a8d7c5e6f981e70cc6617383ae8ae915c0866c2a6c64d05']
};
const cases=createServerClinicalContent({release:R10U_STAGING_RELEASE}).cases;
for(const [id,[count,digest,add=[],drop=[]]] of Object.entries(expected))test(id+' exact original R10U study resolution digest',()=>{
 const c=cases.find(c=>c.id===id);
 const queries=[...new Set([...c.studies.flatMap(s=>[s.id,s.label,...s.aliases]),...add])].filter(q=>!drop.includes(q)).sort();
 assert.equal(queries.length,count);
 const v=studyOrderVocabulary(c.studies,c.studies),rows=queries.map(q=>{const r=v.resolve(q);return [q,r?.study?.id||r?.error||null];});
 assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),digest);
});
