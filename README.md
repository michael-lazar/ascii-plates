<h1 align="center">[><((('>] Ascii Plates</h1>
<p align="center"><img src=".github/screenshot.png" alt="The Ascii Plates editor window" width="800"></p>
<div align="center"><em>A modern unicode art editor.</em></div>
<div align="center"></div>
<div align="center"><em><a href="https://ascii-editor.mozz.us">https://ascii-editor.mozz.us</a></em></div>

## Table of Contents

* [About](#about)
* [Install](#install)
* [LLMs](#llms)
* [License](#license)

## About

Have you ever thought "I want to draw an ASCII art picture". So you start with a text editor like vim or
notepad, but you quickly run into limitations because you can't do things like select part of the
drawing and drag it on top of another part. So you search around and what you find are...

- Endless image-to-ascii converter websites
- [Textmode](https://polyducks.co.uk/pages/what-is-textmode/) editors that use bitmap fonts with shapes and symbols that don't look like text
- Dozens of toy projects with a mishmash of features that look unfinished and abandoned

Why are there so many ASCII art tools, and none of them can draw ASCII art?? Why is the state-of-the-art in ASCII art editors a
15-year old [Java application](http://www.jave.de/)???

𝓐𝓼𝓬𝓲𝓲 𝓟𝓵𝓪𝓽𝓮𝓼 is here! 🎉

You can use it to draw plain text ASCII for your email signature or your README file. It uses your system's font stack, so the art will look the
same when you copy and paste it. It supports unicode and emoji, and all those weird characters like `﷽`.

You can use it to draw pictures for your terminal. It supports ANSI colors (16, 256, and true color) and attributes like blink and underline.

## Install

There's a web version here: [https://ascii-editor.mozz.us](https://ascii-editor.mozz.us)

The desktop application is nicer - it has access to more system fonts, recent files, crash recovery, etc.

For now, I'm only releasing on macOS version because that's what I develop and test with. You can download a build from the [releases](https://github.com/michael-lazar/ascii-plates/releases) page, or run this script:

```
# Run this to install the desktop app on macOS

curl -fsSL https://raw.githubusercontent.com/michael-lazar/ascii-plates/main/install.sh | sh
```

## LLMs

This codebase was written with LLMs. I rarely look at the code myself.

This README and the CHANGELOG are written by hand and intended for humans.

Everything in `docs/` is written by LLMs and should be ignored.

That being said, I have put tremendous effort into polishing, fixing bugs, handling edge cases,
planning out features, changing my mind and removing them, changing my mind again and adding
them back, re-writing hundreds of lines of tooltips so the copy it doesn't read like slop, etc.
In other words, I care about the quality of this project.

## License

[The Human Software License](https://license.mozz.us)

> A hobbyist software license that promotes maintainer happiness
> through personal interactions. Non-human
> [legal entities](https://en.wikipedia.org/wiki/Legal_person) such as
> corporations and agencies aren't allowed to participate.
