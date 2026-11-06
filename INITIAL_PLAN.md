I want to start a new project in the current directory.

This should be a full modern project with git, tooling, unit tests, linting, etc. You have full control and commit and add tooling as you go.

Let's use typescript. It should be buildable as a web app, or an electron app. You are free to choose which libraries and/or frameworks to use. Stay minimal on dependencies, only large supported dependencies and as few as possible, to minimize dependency churn. No more than a handful.

The app will be an ascii art editor.

I am an ascii artist and it will be for myself, but I may decide to open source it in the future.

This editor will have a slight twist to it. It is not a general purpose ascii editor, it is for a specific kind of art and should be a tailor-made special purpose tool. This is why the app will be called "Ascii Plates"

My goal is to create artwork as "plates" in the same sense as 16th/17th century engravings by artists like Flaxman. Each plate will illustrate a scene.

The canvas may have an optional border, with text above/below the border centered with a title or caption. I should be able to adjust the width of the text if it wraps.

I haven't determined the ideal dimensions of a plate yet and it should be resizable, with a resizable border on the inside so I can eyeball the padding / size. A starting point might be something like 16 rows and 50 columns, like a horizontal sheet of paper.

The border should be a black line using unicode drawing characters, maybe the style can be adjustable so I can experiment with rounded corners, dashed lines, etc.

The ascii art itself will heavily involve unicode characters including emoji, box drawing characters, asian characters, and plain text. Both single width and double width should be supported as first-class. I will want to have an extensive character picker with search. It
should support filtering on category, emojis, etc. It should support recently used characters
too.

I will want to be able to click on a cell and navigate with arrow keys, and type directly onto
the canvas. Because this artwork will be emoji-heavy, I will want to support binding function keys to
individual characters or emoji sequences as hotkeys, so I can type them easier. There should be
different hotkey sets that I can use and flip between.

For characters that I only need to use once or twice, I want to be able to add them to the canvas
directly from the character picker without needing to to bind them to a hotkey first.

I will want to be able to change the foreground/background color for characters, as well as the default foreground/background color for the canvas, and the border color. I will want a simple
brush tool. I do not need to draw primitives like squares or circles with the brush, just lines and maybe fill. Consider that I will be mostly be placing things by hand and drawing scenes with emoji characters involved. I will not be drawing normal digital artwork, and need tools to fit my use and not ones that don't.

The UI should clearly show the currently selected colors and character, and the current coordinates. It should also clearly show the canvas size.

The colors can be a typical textmode 16 color palette, with the ability to choose between different themes.

The font can be selected from the installed system fonts, I'm not concerned with needing to load font files or anything like that.

The design of the app should be very straightforward and utilitarian. Consider something like peak 90's windows era design principles, MS paint, TUI applications, etc. Do not add any flair or personal style, keep it to the point. Do not add gradients or animations, or other elements like that. Do not add any prose or try to inject any personality into the labels or help text. Make it plain and straight-forward. That is one of the key design principles for this app.

I do NOT want things like figlet text, gif2ansi conversion, or other algorithmic effects. These are flashy for a demo but are not useful to actual ascii artists. Those types of features are the opposite of the design principle for this app.

Other features that should be supported

- Layers with masks and alpha channels
- Undo/Redo History
- Select boxes, and drag to move characters
- different strategies for pasting (over, transparent, underneath, etc.)
- Lasso tool
- saving and loading files
- importing and exporting to plain text or ansi
- exporting to PNG at a retina resolution
- copy-paste that works with the OS
- dragging files to open them
- dropper tool
- cropping
- smooth zoom with touchpad support

For layers, I do not want to support semi-transparent layers or color mixing, etc. The canvas should always be true textmode so that a cell has at most one character, on fg color, and one bg color. But you can consider how layers might have one a few cells filled and the rest might be transparent.

There should be some ability to tweak the letter spacing, but I imagine this wouldn't be touched too often. The default canvas should display the same way that item2 or textedit might display the text. White background on black text by default, but should be easy to invert too.

Here are some good reference ascii art editors to look towards. They do not share the same constraints as this app, but they can help get into the mindset of developing a typical text art editor with a text canvas.

- https://github.com/victorkashirin/lvllvl
- https://github.com/michael-lazar/moebius-beyond
- https://github.com/nurpax/petmate
