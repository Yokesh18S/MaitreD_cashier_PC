import { Platform } from 'react-native';

export {
  isTandooriItem,
  buildBillThermalHtml,
  buildItemCodesHtml,
  buildHourlyReportHtml,
  buildItemWiseReportHtml,
} from '../utils/printTemplates';

/**
 * Prints HTML silently via Electron IPC (`print-silent`) or hidden browser iframe fallback.
 */
export async function printThermalHtml(html, options = {}) {
  if (typeof window !== 'undefined' && window.electronAPI?.printSilent) {
    return await window.electronAPI.printSilent(html, options);
  }

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return new Promise((resolve) => {
      try {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow?.document;
        if (!doc) {
          document.body.removeChild(iframe);
          resolve({ success: false, failureReason: 'No iframe document' });
          return;
        }
        doc.open();
        doc.write(html);
        doc.close();

        setTimeout(() => {
          try {
            iframe.contentWindow.focus();
            iframe.contentWindow.print();
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
              resolve({ success: true });
            }, 400);
          }
        }, 120);
      } catch (err) {
        resolve({ success: false, failureReason: err.message });
      }
    });
  }

  return { success: false, failureReason: 'Printing not supported on this platform' };
}
