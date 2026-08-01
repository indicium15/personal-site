#!/usr/bin/env python

'''
tag_generator.py

Copyright 2017 Long Qian
Contact: lqian8@jhu.edu

This script creates tags for your Jekyll blog hosted by Github page.
No plugins required.

Run with --check to verify tag/ matches the tags used by posts without
writing anything; exits 1 if it does not. Used by .githooks/pre-commit.
'''

import glob
import os
import sys

post_dir = '_posts/'
tag_dir = 'tag/'

# Drafts are excluded: they are gitignored and never deployed, so a tag that
# only appears in a draft would produce a tag page listing no posts.
filenames = glob.glob(post_dir + '*md')

total_tags = []
for filename in filenames:
    f = open(filename, 'r', encoding='utf8')
    crawl = False
    for line in f:
        if crawl:
            current_tags = line.strip().split(':') 
            if current_tags[0] == 'tags':
                if (current_tags[1].strip().startswith('[')):
                    clean_tag = ''.join(c for c in current_tags[1] if c not in '[]')
                    list_tags = map(str.strip, clean_tag.split(','))
                    total_tags.extend(list_tags)
                else: 
                    list_tags = map(str.strip, current_tags[1].strip().split())
                    total_tags.extend(list_tags)
                crawl = False
                break
        if line.strip() == '---':
            if not crawl:
                crawl = True
            else:
                crawl = False
                break
    f.close()
total_tags = set(total_tags)

# Tag pages are named after the tag, with spaces replaced by underscores.
expected = set(tag.replace(' ', '_') for tag in total_tags)
on_disk = set(os.path.basename(p)[:-3] for p in glob.glob(tag_dir + '*.md'))

if '--check' in sys.argv:
    missing = sorted(expected - on_disk)
    stale = sorted(on_disk - expected)
    for name in missing:
        print('MISSING ' + tag_dir + name + '.md - posts tagged "' + name + '" link to a 404')
    for name in stale:
        print('STALE   ' + tag_dir + name + '.md - no post uses this tag, page renders empty')
    if missing or stale:
        print('Fix with: python tag_generator.py')
        sys.exit(1)
    print("Tags up to date, count", len(expected))
    sys.exit(0)

old_tags = glob.glob(tag_dir + '*.md')
for tag in old_tags:
    os.remove(tag)
    
if not os.path.exists(tag_dir):
    os.makedirs(tag_dir)

for tag in total_tags:
    tag_filename = tag_dir + tag.replace(' ', '_') + '.md'
    f = open(tag_filename, 'a')
    write_str = '---\nlayout: tagpage\ntitle: \"Tag: ' + tag + '\"\ntag: ' + tag + '\nrobots: noindex\n---\n'
    f.write(write_str)
    f.close()
print("Tags generated, count", total_tags.__len__())