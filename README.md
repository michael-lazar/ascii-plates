<h1 align="center">[><((('>] Ascii Plates</h1>
<div align="center"><em>A modern unicode art editor.</em></div>
<div align="center"></div>
<div align="center"><em><a href="https://ascii-editor.mozz.us">https://ascii-editor.mozz.us</a></em></div>

## Table of Contents

* [About](#about)
* [Releases](#releases)
* [LLMs](#llms)
* [License](#license)

## About

Have you ever thought "I want to draw an ASCII art picture". So you start with a text editor like vim or
notepad, but you quickly run into limitations because you can't do things like select part of the
drawing and drag it on top of another part. So you search around and what you find are...

- Endless image-to-ascii converter websites
- [Textmode](https://polyducks.co.uk/pages/what-is-textmode/) editors that use bitmap fonts with shapes and symbols that don't look like text
- TUI editors that are hard to understand
- Dozens of toy projects with a mishmash of features that look unfinished and abandoned

Why are there so many ASCII art tools, and none of them can draw ASCII art?? Why is the state-of-the-art in ASCII art editors a
15-year old [Java application](http://www.jave.de/)???

𝓐𝓼𝓬𝓲𝓲 𝓟𝓵𝓪𝓽𝓮𝓼 is here! 🎉

You can use it to draw plain text ASCII for your email signature or your README file. It uses your system's font stack, so the art will look the
same when you copy and paste it. It supports unicode and emoji, and all those weird characters like `﷽`.

You can use it to draw pictures for your terminal. It supports ANSI colors (16, 256, and true color) and attributes like blink and underline.

## Releases

There's a web version here: [https://ascii-editor.mozz.us](https://ascii-editor.mozz.us)

The desktop application is nicer - it has access to more system fonts, recent files, crash recovery, etc.

Download links are here: [Github Releases](https://github.com/michael-lazar/ascii-plates/releases)

Currently I'm only building for macOS. I don't pay Apple $99/year for a developer certificate, so you
have to [jump through hoops](https://www.google.com/search?q=macos+install+unsigned+package) to install it. 
It's a typical electron project and you can clone it and build it yourself for other platforms.

## LLMs

This codebase was built with LLMs. I don't look at the code.

In fact you should ignore every file in this repo (except for this README, which was written by hand).

That being said, I have put tremendous effort into polishing, fixing bugs, handling edge cases,
planning out features, changing my mind and removing them, changing my mind again and adding
them back, re-writing hundreds of lines of tooltips so the copy it doesn't read like slop, etc.
In other words, I care about this project.

## License

[The Human Software License](https://license.mozz.us)

> A hobbyist software license that promotes maintainer happiness
> through personal interactions. Non-human
> [legal entities](https://en.wikipedia.org/wiki/Legal_person) such as
> corporations and agencies aren't allowed to participate.
