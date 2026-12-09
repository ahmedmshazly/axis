import {createApp} from './_app.mjs';

const app = createApp();
const port = Number(process.env.PORT || 8080);
app.listen(port, () => console.log(`Axis API listening on ${port}`));
