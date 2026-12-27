# Page, saving and export

## The size of the page

![Choosing the drawing size](images/page.png)

Journals ask for figures of a set width. **Drawing Size**, on the Page tab, has
the columns of ACS, Nature, Science, Elsevier and others, paper sizes and slides,
or your own. Draw at the final size: 9 pt text on the page is 9 pt in print.

**Fit to Drawing** trims the page to what is on it. **Endless Page** lets you
draw past the edge.

## Saving

**Save** writes an SVG file. A browser, Inkscape or Illustrator shows it, and
kPaint opens it with every object still editable: molecules turn, and reactions
can be rewritten.

**Open** also reads SVG files from other programs, and the `.kpaint` drawings of
the first KhervePaint.

If kPaint or the computer stops before you save, nothing much is lost: kPaint
keeps a copy of an unsaved drawing, a moment after each change. The next start
offers to **bring it back**. Save it then as usual.

## Exporting

![The export window](images/export.png)

| Choose | For |
|---|---|
| PNG | Word, slides and web pages |
| TIFF | Most journals |
| PDF | LaTeX, and journals that want vectors |
| EPS | Journals that ask for it, and Illustrator |
| SVG | Another drawing program |
| JPEG | Where nothing else is accepted |

A PDF holds the letters it uses, Greek and Chinese ones too, so it looks the
same on every computer, and its text can be searched and copied. An EPS holds its
letters as outlines; it cannot hold see-through parts, so those become a picture at
600 dpi.

Choose your **Journal** and the window lists what it would send back; see
[Ready for the journal](07-figures.md). For line art most journals ask for 600 dpi or more. *Clear background* leaves
out the white page. **Copy Picture** (Ctrl+Shift+C) puts what is picked on the
clipboard, to paste in a document.

## Printing

**Print** (Ctrl+P) prints the drawing at its real size, or smaller when the paper is too small.

## Drawings in other documents

- **kBook.** Click *Open in KhervePaint* on a drawing cell. If the old KhervePaint starts instead,
  open the arrow beside it and choose the kPaint app. kPaint shows a bar at the top: each save, or
  **Update kBook**, puts the new drawing in the cell. **Update and Close** does both.
- **kTeX, Word and others.** Turn on **Keep Beside ▸ PDF** or **PNG** on the Page tab. Each save then
  also writes that picture beside the drawing, with the same name, so a document that shows it is
  up to date the next time it is typeset or refreshed.

When another program changes the drawing's file, kPaint reads it again. It asks first if you have
unsaved changes.
