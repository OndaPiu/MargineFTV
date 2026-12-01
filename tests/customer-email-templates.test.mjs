import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultEmailTemplates,emailTemplateProblem,renderCustomerEmail,emailPreviewValues} from '../lib/customer-email-templates.ts';

test('rejects unknown or unfinished placeholders, missing personal links and multiline subjects',()=>{
 for(const body of ['Ciao {{email}}, {{link_installazione}}','Ciao {{nome_cliente}, {{link_installazione}}','Ciao senza link'])assert.ok(emailTemplateProblem({subject:'Oggetto',body}));
 assert.ok(emailTemplateProblem({subject:'Oggetto\r\nBcc: other@example.invalid',body:defaultEmailTemplates.firstSend.body}));
 for(const template of Object.values(defaultEmailTemplates))assert.equal(emailTemplateProblem(template),null);
});
test('renders personal values once without interpreting customer text as another placeholder',()=>{
 const values={...emailPreviewValues,nome_cliente:'Cliente {{stato}}',messaggio_cliente:'<script>test</script> € à è'};
 const rendered=renderCustomerEmail({subject:'Per {{nome_cliente}}',body:'{{nome_cliente}}\n{{messaggio_cliente}}\n{{link_installazione}}'},values);
 assert.equal(rendered.subject,'Per Cliente {{stato}}');
 assert.equal(rendered.body,'Cliente {{stato}}\n<script>test</script> € à è\n'+values.link_installazione);
 assert.equal(defaultEmailTemplates.firstSend.subject,'Onda FTV · Segui la tua installazione');
});
