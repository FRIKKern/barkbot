import {conversationOf} from './oracle'

// fixtures/states/oracle-panel-closed.json: the conversation with the panel closed (1.11.1 has the column 768 wide there, 1.3.0 had 920).
export default {...conversationOf('panel-closed'), panelOpen: false}
