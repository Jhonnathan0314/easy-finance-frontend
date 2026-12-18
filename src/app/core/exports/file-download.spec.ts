import { filenameFromContentDisposition, saveBlob } from './file-download';

describe('file-download', () => {
  it('lee filename entre comillas, sin comillas y filename* UTF-8', () => {
    expect(filenameFromContentDisposition('attachment; filename="informe.xlsx"', 'x')).toBe('informe.xlsx');
    expect(filenameFromContentDisposition('attachment; filename=respaldo.zip', 'x')).toBe('respaldo.zip');
    expect(filenameFromContentDisposition("attachment; filename=\"a.xlsx\"; filename*=UTF-8''informe%20a%C3%B1o.xlsx", 'x')).toBe('informe año.xlsx');
  });

  it('usa el respaldo si falta la cabecera o el nombre, y neutraliza separadores de ruta', () => {
    expect(filenameFromContentDisposition(null, 'fallback.xlsx')).toBe('fallback.xlsx');
    expect(filenameFromContentDisposition('attachment', 'fallback.xlsx')).toBe('fallback.xlsx');
    expect(filenameFromContentDisposition('attachment; filename="../../etc/passwd"', 'x')).toBe('.._.._etc_passwd');
  });

  it('añade el ancla al DOM, la quita y revoca la URL con retraso', () => {
    jasmine.clock().install();
    spyOn(URL, 'createObjectURL').and.returnValue('blob:x');
    const revoke = spyOn(URL, 'revokeObjectURL');
    let attachedDuringClick = false;
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      attachedDuringClick = this.isConnected && this.download === 'a.zip';
    });

    saveBlob(new Blob(['x']), 'a.zip');

    expect(attachedDuringClick).toBeTrue();
    expect(document.querySelector('a[download="a.zip"]')).toBeNull();
    expect(revoke).not.toHaveBeenCalled();
    jasmine.clock().tick(60_000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    jasmine.clock().uninstall();
  });
});
