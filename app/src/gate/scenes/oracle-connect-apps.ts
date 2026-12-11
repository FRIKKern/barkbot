import {oracle} from './oracle'

// fixtures/states/oracle-connect-apps.json: the main screen with the connect-apps view open over it.
// Captured on Friday 2026-11-27 on Grok Bot 1.3.0 (decision 0011), so Calendar's tile reads Fri over 27
// (span 514, 515). The 1.2.3 capture it replaced was Thursday 2026-11-19, with Calendar's and Contacts'
// Connect under way, a look ours does not draw.
export default {...oracle, overlay: 'connect-apps', apps: {today: '2026-11-27'}}
