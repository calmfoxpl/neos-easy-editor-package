import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';

import {normalize} from '../../Resources/Private/JavaScript/src/normalize.js';
import {toBlocks, cleanTable, cleanAlt, youtubeId} from '../../Resources/Private/JavaScript/src/blocks.js';
import {extractRtfPictures, matchEmbeddedPictures, decodeDataUrl, sniffType} from '../../Resources/Private/JavaScript/src/pictures.js';
import {arrange} from '../../Resources/Private/JavaScript/src/plugin.js';

const {DOMParser} = new JSDOM('').window;
const clean = (html, headings) => normalize(html, {DOMParser, headings});
const compact = html => html.replace(/\s*\n\s*/g, '').replace(/\s+/g, ' ').trim();

// What Word puts on the clipboard, shortened: office namespaces, conditional comments,
// lists written as paragraphs, a picture that is only a path on the author's disk.
const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta name=Generator content="Microsoft Word 15"><style><!--
p.MsoNormal{margin:0cm;font-size:11.0pt;}
@list l0{mso-list-id:1;}
@list l0:level1{mso-level-number-format:bullet;mso-level-text:\\F0B7;font-family:Symbol;}
@list l0:level2{mso-level-number-format:bullet;mso-level-text:o;}
@list l1{mso-list-id:2;}
@list l1:level1{mso-level-tab-stop:none;}
--></style></head><body lang=PL><!--StartFragment-->
<h1>Title<o:p></o:p></h1>
<p class=MsoNormal><span style='font-size:12.0pt'>First with <b>bold</b>, <i>italics</i> and <a href="https://example.org/">a link</a>.<o:p></o:p></span></p>
<p class=MsoNormal><o:p>&nbsp;</o:p></p>
<h2>Section<o:p></o:p></h2>
<p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>One<o:p></o:p></p>
<p class=MsoListParagraphCxSpMiddle style='text-indent:-18.0pt;mso-list:l0 level2 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>o<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]>Nested<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>Two<o:p></o:p></p>
<p class=MsoListParagraph style='text-indent:-18.0pt;mso-list:l1 level1 lfo2'><![if !supportLists]><span style='mso-list:Ignore'>1.<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]>Step<o:p></o:p></p>
<p class=MsoNormal><span style='mso-no-proof:yes'><!--[if gte vml 1]><v:shape id="P1" type="#_x0000_t75"><v:imagedata src="file:///C:/Temp/clip_image001.jpg"/></v:shape><![endif]--><![if !vml]><img width=604 height=403 src="file:///C:/Temp/clip_image002.jpg" alt="The team" v:shapes="P1"><![endif]></span><o:p></o:p></p>
<p class=MsoNormal>After the picture.<o:p></o:p></p>
<table class=MsoTableGrid border=1><tr><td width=302><p class=MsoNormal><b>Player</b><o:p></o:p></p></td><td><p class=MsoNormal>Points<o:p></o:p></p></td></tr><tr><td colspan=2><p class=MsoNormal>Smith<o:p></o:p></p></td></tr></table>
<p class=MsoNormal><a href="https://www.youtube.com/watch?v=3t--xESnQ3w">https://www.youtube.com/watch?v=3t--xESnQ3w</a><o:p></o:p></p>
<p class=MsoNormal>The end.<o:p></o:p></p>
<!--EndFragment--></body></html>`;

test('Word: office markup goes, lists become lists, headings move below the page title', () => {
    const html = compact(clean(WORD, [2, 3, 4]).innerHTML);

    assert.ok(!/<o:p|<v:|<!--|mso-list/.test(html), html);
    assert.match(html, /<h2>Title<\/h2>/);
    assert.match(html, /<h3>Section<\/h3>/);
    assert.match(html, /<ul><li>One<ul><li>Nested<\/li><\/ul><\/li><li>Two<\/li><\/ul><ol><li>Step<\/li><\/ol>/);
    assert.ok(!html.includes('·'), 'typed bullets are gone');
    assert.equal((html.match(/<img /g) || []).length, 1, 'the VML duplicate of the picture is gone');
    assert.ok(!/<p[^>]*>(&nbsp;|\s)*<\/p>/.test(html), 'no empty paragraphs');
});

test('Word: the document comes apart in order', () => {
    const blocks = toBlocks(clean(WORD, [2, 3, 4]), {image: true, table: true, video: true});

    assert.deepEqual(blocks.map(block => block.type), ['text', 'image', 'text', 'table', 'video', 'text']);
    assert.deepEqual(blocks[1], {type: 'image', src: 'file:///C:/Temp/clip_image002.jpg', alt: 'The team'});
    assert.equal(blocks[3].html, '<table><tbody><tr><td><strong>Player</strong></td><td>Points</td></tr><tr><td colspan="2">Smith</td></tr></tbody></table>');
    assert.deepEqual(blocks[4], {type: 'video', id: '3t--xESnQ3w', url: 'https://www.youtube.com/watch?v=3t--xESnQ3w'});
    assert.match(blocks[5].html, /The end\./);
});

test('kinds the project has no element for stay in the text', () => {
    const blocks = toBlocks(clean(WORD, [2, 3, 4]), {image: true, table: false, video: false});

    assert.deepEqual(blocks.map(block => block.type), ['text', 'image', 'text']);
    assert.match(blocks[2].html, /<table/);
    assert.match(blocks[2].html, /youtube\.com/);
});

test('headings: all levels allowed, nothing moves; none allowed, they become bold paragraphs', () => {
    assert.match(clean('<h1>A</h1><h3>B</h3>').innerHTML, /<h1>A<\/h1><h3>B<\/h3>/);
    assert.equal(clean('<h1>A</h1><p>text</p>', []).innerHTML, '<p><strong>A</strong></p><p>text</p>');
    assert.equal(clean('<h1>A</h1><h2>B</h2><h5>C</h5>', [2, 3]).innerHTML, '<h2>A</h2><h3>B</h3><h3>C</h3>');
});

test('Google Docs: the wrapper goes, styled spans become tags, list items lose their paragraphs', () => {
    const html = clean(`<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1c2">
        <p dir="ltr"><span style="font-weight:700;">Bold</span> <span style="font-style:italic;">italic</span>
        <a href="https://example.org/"><span style="text-decoration:underline;color:#1155cc;">link</span></a></p>
        <ul><li dir="ltr"><p dir="ltr" role="presentation"><span>One</span></p></li></ul>
        <p dir="ltr"><span><img src="https://lh7-us.googleusercontent.com/docsz/abc" width="602" height="400"></span></p>
    </b>`).innerHTML;

    assert.ok(!html.includes('docs-internal-guid'));
    assert.match(html, /<strong>Bold<\/strong>/);
    assert.match(html, /<em>italic<\/em>/);
    assert.ok(!/<u>/.test(html), 'a link is not underlined twice');
    assert.match(compact(html), /<li dir="ltr"><span>One<\/span><\/li>/);

    const blocks = toBlocks(clean(`<p>Before <img src="https://example.org/a.png" width="600"> after</p>`), {image: true});
    assert.deepEqual(blocks.map(block => block.type), ['text', 'image', 'text']);
    assert.equal(blocks[0].html, '<p>Before </p>');
    assert.equal(blocks[2].html, '<p> after</p>');
});

test('pictures: tiny ones are not pictures, a linked one counts as the picture', () => {
    const blocks = toBlocks(clean(`<p>Text <img src="https://example.org/smile.png" width="16" height="16"></p>
        <a href="https://example.org/big.jpg"><img src="https://example.org/small.jpg" alt="Hall"></a>`), {image: true});

    assert.deepEqual(blocks.map(block => block.type), ['text', 'image']);
    assert.equal(blocks[1].alt, 'Hall');
});

test('plain web copy without blocks stays one inline text', () => {
    const body = clean('<span>just <b>words</b></span>');
    assert.deepEqual(toBlocks(body, {image: true, table: true, video: true}).map(block => block.type), ['text']);
    assert.equal(body.innerHTML, '<span>just <b>words</b></span>');
});

test('video links: every address YouTube gives out', () => {
    ['https://www.youtube.com/watch?v=3t--xESnQ3w', 'https://youtu.be/3t--xESnQ3w?t=10', 'https://www.youtube.com/embed/3t--xESnQ3w',
        'https://www.youtube.com/shorts/3t--xESnQ3w', 'https://www.youtube.com/watch?feature=share&v=3t--xESnQ3w'].forEach(url => {
        assert.equal(youtubeId(url), '3t--xESnQ3w', url);
    });
    assert.equal(youtubeId('https://example.org/watch?v=3t--xESnQ3w'), null);

    // A link inside a sentence is a link, not a video.
    const blocks = toBlocks(clean('<p>See https://youtu.be/3t--xESnQ3w now</p>'), {video: true});
    assert.deepEqual(blocks.map(block => block.type), ['text']);
});

test('tables: structure and cell formatting stay, everything else goes', () => {
    const table = clean(`<table style="width:100%"><thead><tr><th class="x">A</th></tr></thead>
        <tr><td rowspan="2" onclick="alert(1)"><p>One</p><p><i>Two</i></p></td><td><a href="javascript:alert(1)">x</a><script>alert(1)</script></td></tr></table>`).querySelector('table');

    assert.equal(cleanTable(table), '<table><thead><tr><th>A</th></tr></thead><tbody><tr><td rowspan="2">One<br><em>Two</em></td><td>x</td></tr></tbody></table>');
});

// {\*\shppict{\pict … \pngblip … hex}}{\nonshppict{\pict … \wmetafile8 … hex}}, as Word writes every picture
const png = '89504e470d0a1a0a0000000d49484452';
const jpeg = 'ffd8ffe000104a464946000101000048';
const RTF = `{\\rtf1\\ansi{\\*\\shppict{\\pict{\\*\\picprop\\shplid1025{\\sp{\\sn shapeType}{\\sv 75}}}\\picscalex100\\picw100\\pich100\\picwgoal1500\\pichgoal1500\\pngblip\\bliptag-123{\\*\\blipuid 0a0b0c0d}${png.slice(0, 8)}\n${png.slice(8)}}}`
    + `{\\nonshppict{\\pict\\picw100\\pich100\\wmetafile8\\bliptag-123 010009000003}}\\par text `
    + `{\\*\\shppict{\\pict\\jpegblip\\bliptag77 ${jpeg}}}{\\nonshppict{\\pict\\wmetafile8 0100}}}`;

test('RTF: the pictures come out in order, without their metafile copies', () => {
    const pictures = extractRtfPictures(RTF);

    assert.deepEqual(pictures.map(picture => picture.type), ['image/png', 'image/jpeg']);
    assert.equal(Buffer.from(pictures[0].bytes).toString('hex'), png);
    assert.equal(Buffer.from(pictures[1].bytes).toString('hex'), jpeg);
});

test('RTF: pictures are paired with the document only when the counts agree', () => {
    assert.equal(matchEmbeddedPictures(2, RTF).filter(Boolean).length, 2);
    assert.deepEqual(matchEmbeddedPictures(3, RTF), [null, null, null]);
    assert.deepEqual(matchEmbeddedPictures(2, ''), [null, null]);
    assert.deepEqual(matchEmbeddedPictures(0, RTF), []);

    // A format no browser shows keeps its place, so the others still land where they belong.
    const withEmf = RTF.replace('\\jpegblip', '\\emfblip');
    const matched = matchEmbeddedPictures(2, withEmf);
    assert.equal(matched[0].type, 'image/png');
    assert.equal(matched[1], null);
});

test('RTF: a picture the document shows only a part of is marked', () => {
    assert.deepEqual(extractRtfPictures(RTF).map(picture => picture.cropped), [false, false]);

    const cropped = RTF.replace('\\picscalex100', '\\piccropl0\\piccropr240\\piccropt0\\piccropb0\\picscalex100');
    assert.deepEqual(extractRtfPictures(cropped).map(picture => picture.cropped), [true, false]);
});

test('data: URLs decode to the bytes they hold', () => {
    const picture = decodeDataUrl('data:image/png;base64,' + Buffer.from(png, 'hex').toString('base64'));
    assert.equal(picture.type, 'image/png');
    assert.equal(Buffer.from(picture.bytes).toString('hex'), png);
    assert.equal(decodeDataUrl('data:text/html;base64,PGI+'), null);
    assert.equal(decodeDataUrl('https://example.org/a.png'), null);
});

test('a picture is what its bytes say, not what its source calls it', () => {
    // Word for Mac hands over JPEG data labelled image/png.
    assert.equal(decodeDataUrl('data:image/png;base64,' + Buffer.from(jpeg, 'hex').toString('base64')).type, 'image/jpeg');
    // Markup dressed up as a picture is none.
    assert.equal(decodeDataUrl('data:image/png;base64,' + Buffer.from('<svg onload="alert(1)"></svg>').toString('base64')), null);
    assert.equal(decodeDataUrl('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E'), null);

    assert.equal(sniffType(Buffer.from('474946383961010001000000', 'hex')), 'image/gif');
    assert.equal(sniffType(Buffer.from('524946461a00000057454250', 'hex')), 'image/webp');
    assert.equal(sniffType(Buffer.from('0100090000031a0000000000', 'hex')), null);
    assert.equal(sniffType(new Uint8Array(0)), null);

    // \pngblip that holds no PNG keeps its place and is not used.
    const broken = RTF.replace(png.slice(0, 8), '00000000');
    assert.deepEqual(extractRtfPictures(broken).map(picture => picture.type), [null, 'image/jpeg']);
});

// What Word for Mac 16 puts on the clipboard: real list markers, the picture once as VML
// in a comment and once as a data: URL, its description behind labels.
const WORD_MAC = `<html xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><style><!--
@list l0:level1 {mso-level-tab-stop:none; mso-level-number-position:left; margin-left:0cm; text-indent:0cm;}
@list l1:level1 {mso-level-number-format:bullet; mso-level-text:●; mso-level-tab-stop:none; text-indent:-18.0pt;}
@list l1:level2 {mso-level-number-format:bullet; mso-level-text:○; mso-level-tab-stop:none; text-indent:-18.0pt;}
--></style></head><body lang=en-PL style='tab-interval:36.0pt;
word-wrap:break-word'>
<!--StartFragment-->

<p class=MsoListParagraph style='margin-left:36.0pt;text-indent:-18.0pt;
mso-list:l1 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>●<span
style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![endif]>Punkt
pierwszy<o:p></o:p></p>

<p class=MsoListParagraph style='margin-left:72.0pt;text-indent:-18.0pt;
mso-list:l1 level2 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>○<span
style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span><![endif]>Punkt
zagnieżdżony<o:p></o:p></p>

<p class=MsoListParagraph style='margin-left:0cm;text-indent:0cm;mso-list:l0 level1 lfo2'><![if !supportLists]><span
style='mso-list:Ignore'>1.<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;
</span></span><![endif]>Krok pierwszy<o:p></o:p></p>

<p class=MsoNormal><span style='mso-no-proof:yes'><!--[if gte vml 1]><v:shapetype
 id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" filled="f" stroked="f">
 <v:stroke joinstyle="miter"/>
</v:shapetype><v:shape id="red" o:spid="_x0000_i1026" type="#_x0000_t75" alt="Title: Radość po meczu - Description: Radość po meczu"
 style='width:300pt;height:151pt;visibility:visible' o:gfxdata="UEsDBBQABgAIAAAAIQA0Ev94FAEAAFACAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbKSSy07DMBBF">
 <v:imagedata src="file:////Users/someone/Library/Group%20Containers/clip_image001.png" o:title=""/>
</v:shape><![endif]--><![if !vml]><img border=0 width=300 height=151
src="data:image/png;base64,${Buffer.from(jpeg, 'hex').toString('base64')}"
alt="Title: Radość po meczu - Description: Radość po meczu" v:shapes="red"><![endif]></span><o:p></o:p></p>

<p class=MsoNormal>Po zdjęciu.<o:p></o:p></p>

<!--EndFragment-->
</body></html>`;

test('Word for Mac: lists, and the picture once, with the description the author gave it', () => {
    const blocks = toBlocks(clean(WORD_MAC, [2, 3]), {image: true});

    assert.deepEqual(blocks.map(block => block.type), ['text', 'image', 'text']);
    // Word breaks its lines in the middle of a sentence; in HTML that is a space.
    assert.equal(blocks[0].html.replace(/\s+/g, ' '), '<ul><li>Punkt pierwszy<ul><li>Punkt zagnieżdżony</li></ul></li></ul><ol><li>Krok pierwszy</li></ol>');
    assert.equal(blocks[1].alt, 'Radość po meczu');
    assert.equal(decodeDataUrl(blocks[1].src).type, 'image/jpeg');
    assert.match(blocks[2].html, /Po zdjęciu\./);
});

test('alternative texts lose what Word adds to them', () => {
    assert.equal(cleanAlt('Title: Hala - Description: Kibice na trybunach'), 'Kibice na trybunach');
    assert.equal(cleanAlt('Title: Hala - Description: '), 'Hala');
    assert.equal(cleanAlt('A group of people playing basketball\n\nDescription automatically generated'), 'A group of people playing basketball');
    assert.equal(cleanAlt('Obraz zawierający osoba, sport Opis wygenerowany automatycznie'), 'Obraz zawierający osoba, sport');
    assert.equal(cleanAlt('  Kibice\n na trybunach '), 'Kibice na trybunach');
    assert.equal(cleanAlt(null), '');
});

test('arrange: the edited element keeps the first text, the rest goes around it', () => {
    const image = {type: 'image', asset: 'a'};
    const table = {type: 'table', html: '<table></table>'};

    // In the middle of a text: before + pasted text stay, the rest follows.
    assert.deepEqual(arrange('<p>a</p>', [{type: 'text', html: '<p>b</p>'}, image, {type: 'text', html: '<p>c</p>'}], '<p>d</p>'), {
        text: '<p>a</p><p>b</p>',
        before: [],
        after: [image, {type: 'text', html: '<p>c</p><p>d</p>'}]
    });
    // At the very start, a picture first: it goes in front, the element keeps the text.
    assert.deepEqual(arrange('', [image, {type: 'text', html: '<p>b</p>'}, table], ''), {
        text: '<p>b</p>',
        before: [image],
        after: [table]
    });
    // Only a picture, into an empty element: the element stays, empty, below it.
    assert.deepEqual(arrange('', [image], ''), {text: '', before: [image], after: []});
    // Only a picture, at the end of a text.
    assert.deepEqual(arrange('<p>a</p>', [image], ''), {text: '<p>a</p>', before: [], after: [image]});
});

test('headings become elements of their own when the project has a heading element', () => {
    const html = '<p>Intro.</p><h2>First <b>section</b></h2><p>Body.</p><ul><li>One</li></ul><h3> Sub&nbsp;part </h3><p>More.</p><h2> </h2>';
    const blocks = toBlocks(clean(html, [2, 3, 4]), {heading: true});

    assert.deepEqual(blocks.map(block => block.type), ['text', 'heading', 'text', 'heading', 'text']);
    assert.deepEqual(blocks[1], {type: 'heading', level: 'h2', html: 'First section'});
    assert.deepEqual(blocks[3], {type: 'heading', level: 'h3', html: 'Sub part'});
    assert.match(blocks[2].html, /<p>Body\.<\/p><ul>/);

    const kept = toBlocks(clean(html, [2, 3, 4]), {image: true});
    assert.deepEqual(kept.map(block => block.type), ['text']);
});
