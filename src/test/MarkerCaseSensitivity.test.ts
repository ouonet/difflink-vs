import { expect } from 'chai';
import { scanMarkers } from '../markers/MarkerScanner';

describe('Marker Case Sensitivity', () => {
    it('recognizes @difflink (all lowercase)', () => {
        const text = '// @difflink: src/file.ts';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/file.ts');
    });

    it('recognizes @DIFFLINK (all uppercase)', () => {
        const text = '// @DIFFLINK: src/file.ts';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/file.ts');
    });

    it('recognizes @DiffLink (mixed case)', () => {
        const text = '// @DiffLink: src/file.ts';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/file.ts');
    });

    it('recognizes @dIfFlInK (weird case)', () => {
        const text = '// @dIfFlInK: src/file.ts';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/file.ts');
    });
});
