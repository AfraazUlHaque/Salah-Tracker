// Official provider: Meta WhatsApp Cloud API.
// Business-initiated messages must use a pre-approved template. Create one in WhatsApp Manager
// with ONE body variable, e.g.  "Assalamu alaikum! {{1}}"  and put its name in WA_CLOUD_TEMPLATE.
// The Cloud API cannot post into ordinary WhatsApp groups, so group reminders are skipped here.

const cfg = () => ({
    token: process.env.WA_CLOUD_TOKEN,
    phoneId: process.env.WA_CLOUD_PHONE_NUMBER_ID,
    template: process.env.WA_CLOUD_TEMPLATE,
    lang: process.env.WA_CLOUD_TEMPLATE_LANG || 'en',
    version: process.env.WA_GRAPH_VERSION || 'v21.0',
});

let lastError = null;

function configured() {
    const c = cfg();
    return !!(c.token && c.phoneId && c.template);
}

async function sendText(to, text) {
    const c = cfg();
    if (!configured()) throw new Error('Cloud API env vars are missing (WA_CLOUD_TOKEN, WA_CLOUD_PHONE_NUMBER_ID, WA_CLOUD_TEMPLATE).');
    if (to.includes('@')) throw new Error('The Cloud API cannot send to groups.');

    const res = await fetch(`https://graph.facebook.com/${c.version}/${c.phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: to.replace(/\D/g, ''),
            type: 'template',
            template: {
                name: c.template,
                language: { code: c.lang },
                // Template variables cannot contain newlines or tabs.
                components: [{ type: 'body', parameters: [{ type: 'text', text: text.replace(/\s*\n\s*/g, ' · ').slice(0, 1000) }] }],
            },
        }),
    });
    if (!res.ok) {
        const body = await res.text();
        lastError = `${res.status}: ${body.slice(0, 300)}`;
        throw new Error('Cloud API error ' + lastError);
    }
    lastError = null;
}

module.exports = {
    name: 'cloud',
    supportsGroups: false,
    start: async () => {},
    sendText,
    listGroups: async () => [],
    status: () => ({ provider: 'cloud', status: configured() ? 'ready' : 'not-configured', error: lastError }),
};
