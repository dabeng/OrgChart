import OrgChart from './orgchart.ts';
import { installLoaders, loadCanvas } from './services/Dependencies';

installLoaders({
  async canvas() {
    const engine = await import('leafer-ui');
    await import('@leafer-in/viewport');
    return engine;
  },
  async html() { return (await import('html2canvas')).default; },
  async pdf() { return (await import('jspdf')).jsPDF; }
});

export { OrgChart as default, loadCanvas };
