# chaitanyajadhav.com

A plain-text personal site built with [Jekyll](https://jekyllrb.com). All text lives in Markdown files.

| To change | Edit |
| --- | --- |
| The introduction and projects on the home page | `index.md` |
| The About page | `about.md` |
| A post | `_posts/YYYY-MM-DD-name.md` |
| Colours, type and spacing | `public/css/site.css` |
| Links in the footer | `_config.yml` |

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

Each tag needs a page in `tag/`. Run `git config core.hooksPath .githooks` once per clone to have them created on commit, or run `python3 tag_generator.py`.

The image shown when a post is shared on LinkedIn or WhatsApp is drawn from its title when the site is built, by `_plugins/cards.rb`.

## Running it locally

```
bundle install
bundle exec jekyll serve
```

## Credits

The typefaces are iA Writer Quattro and, for code, iA Writer Mono, both from [iA Fonts](https://github.com/iaolo/iA-Fonts) (licence in `public/fonts`). The colours are no. 297 in Sanzo Wada's *A Dictionary of Color Combinations*.
