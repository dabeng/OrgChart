import OrgChart from 'orgchart';
import LightChart, { loadCanvas } from 'orgchart/light';
await loadCanvas();
new LightChart('#chart', { data: { id: 1 }, renderer: 'canvas' });
new OrgChart('#chart', { data: { id: 1 } });
