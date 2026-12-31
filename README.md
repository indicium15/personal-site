# chaitanyajadhav.com

A plain-text personal site built with [Jekyll](https://jekyllrb.com). All text lives in Markdown files.

| To change | Edit |
| --- | --- |
| The introduction on the home page | `index.md` |
| The projects on the home page, with their pictures and videos | the `projects` list at the top of `index.md`; `post` is the project's post on this site, or use `link` for a page elsewhere until there is one |
| The books under Currently Reading | `_data/reading.yml` |
| A post | `_posts/YYYY-MM-DD-name.md` |
| Colours, type and spacing | `public/css/site.css` |
| Email, GitHub and LinkedIn icons in the header | `_config.yml` |

## Writing a post

```
---
layout: post
title: "Title"
date: 2026-01-31
categories: FOOTBALL
tags: football
---
```

`categories` is part of the post's address, so don't change it after publishing. Separate several tags with spaces. The first tag decides which posts are suggested at the end. Add `demo: https://...` to show a demo link beside the date.

The post's cover is the first picture in its text, or the still of its first video, as long as the file is stored on this site. It appears large under "Read next". To choose another, add `image: /assets/folder/name.jpg`. To have none, add `image: none`; the opening words are shown instead.

The small square beside the title on the home page and tag pages, and the picture on the post's link preview, come from one file in `_cards/`, named with `card_picture: name.png`. The commands that make the two files are at the top of `_plugins/cards.rb` and `_plugins/covers.rb`. A post without `card_picture` shows its cover in the square. Add `olive: true` if the picture is drawn on the site's own dark olive, so that it isn't tinted.

A small square is added after the last word of every post.

Images are written as `![What the image shows](/assets/folder/name.png)`. The words in brackets are read out by screen readers. Images, videos and embedded charts fill the text column by themselves, so they need no size. Readers can tap any image to enlarge it.

To add a caption:

```
<figure>
  <img src="/assets/folder/name.png" alt="What the image shows">
  <figcaption>The caption</figcaption>
</figure>
```

For a short clip, use a video instead of a GIF, which is often ten times larger. The site adds the play and pause button. `poster` is a still shown until the video plays.

```
<video src="/assets/folder/clip.mp4" poster="/assets/folder/clip.jpg" aria-label="What the clip shows" autoplay loop muted playsinline></video>
```

Pitch diagrams are drawn by the site. The players and arrows go in `_data/pitches.yml`, where the first lines explain how, and the post shows one by its name there:

```
<figure class="pitch">
  {% include pitch.html show="la-masia-press" alt="What the diagram shows" us="Barcelona" them="Porto" %}
  <figcaption>
    <p>The caption</p>
  </figcaption>
</figure>
```

Code samples longer than 15 lines fold by themselves, with a button that shows the rest.

To list sources, add them to the same block at the top of the file. They appear as a numbered list at the end of the post. `title` can be left out, and the link then shows `from` instead.

```
sources:
  - title: "The Genius of Sherlock Explained"
    from: Fstoppers
    url: https://fstoppers.com/critiques/genius-sherlock-explained-161363
```

Keep the quotes around titles, because a colon in an unquoted title breaks the build.

To add a side note, use a Markdown footnote. It shows in the margin on wide screens and opens when its number is tapped on small ones.

```
My Extended Essay[^essay] was centered around...

[^essay]: A 4000-word research paper that I wrote while doing the IB Diploma.
```

To point a side note at an entry in `sources`, write `[^name]: {% include source.html n=1 %}`, where `n` is its place in the list.

Each tag needs a page in `tag/`. Run `git config core.hooksPath .githooks` once per clone to have them created on commit, or run `python3 tag_generator.py`.

The image shown when a post is shared on LinkedIn or WhatsApp is drawn from its title, and its `card_picture` if it has one, when the site is built, by `_plugins/cards.rb`.

## Projects on the home page

A project's post isn't listed a second time under Writing. It shows there once one of its tags is tapped.

Each entry in the `projects` list in `index.md` looks like this:

```
  - name: Kinnect
    post: /hackathon/2026/01/12/gemini-hackathon/
    image: /assets/projects/kinnect-16x9.jpg
    video: /assets/projects/kinnect-16x9.mp4
    shows: What the picture or video shows, for screen readers
```

Two optional lines change how a picture looks while another one is being read: `bright: true` dims one with a white background more, and `olive: true` leaves out the tint for one that is already in the site's olive.

`image` is the picture, or the still shown before the video plays. Leave out `video` for a picture only. Every project's picture and video is 16:9, so that they all show at one size. Keep clips short, silent and under about 300 KB. They play only while their title is lit, load shortly before that, and stay still for visitors who have reduced motion on.

## Photos

The photos at `/photos/` come from `_data/photos.yml`, which explains its own lines. Only add small copies to `assets/photos/`, never originals: this repository is public. Export them with the location and camera data removed. Tapping a place in the list shows only its photos. The page's link preview is `public/preview-kanda.jpg`, named in `photos.html`.

The Photos section on the home page lists every place, with the photo marked `home: true` for each. To take the section out, delete the `photo-cities.html` line in `_layouts/home.html`.

## Currently Reading

The books at the bottom of the home page come from `_data/reading.yml`. Each one looks like this:

```
- title: "God Emperor of Dune"
  author: Frank Herbert
  cover: /assets/books/god-emperor-of-dune.jpg
  link: https://www.goodreads.com/book/show/44439415
```

The cover leads to `link`, which can be left out. Save the cover in `assets/books/`, ideally at least 600 pixels wide. To swap a cover, replace its file. When the list is empty, the section disappears.

## Running it locally

```
bundle install
bundle exec jekyll serve
```

## Credits

The typefaces are iA Writer Quattro and, for code, iA Writer Mono, both from [iA Fonts](https://github.com/iaolo/iA-Fonts) (licence in `public/fonts`). The colours are no. 297 in Sanzo Wada's *A Dictionary of Color Combinations*.
