# Puts a small square after the last word of a post. If the post ends with
# something other than text, such as an image, the square gets its own line.

module EndMark
  MARK = '<span class="end-mark" aria-hidden="true"></span>'
  FOOTNOTES = '<div class="footnotes"'
  # Closing tags of blocks that hold text, right at the end.
  CLOSING = %r{(?:\s*</(?:p|li|ul|ol|blockquote|h[1-6])>)+\s*\z}
  # What those blocks must not end with for the square to follow a word.
  NOT_TEXT = %r{(?:<(?:img|br|hr|input)\b[^>]*>|</(?:video|audio|iframe|svg|picture|figure|table|pre|div|button)>|<(?:p|li)\b[^>]*>)\s*\z}

  def end_mark(html)
    text, footnotes, rest = html.to_s.partition(FOOTNOTES)
    closing = text[CLOSING]
    before = closing ? text[0...-closing.length].rstrip : text.rstrip
    marked =
      if closing && !before.match?(NOT_TEXT)
        # The no-break space keeps the square on the line of the last word.
        "#{before}&nbsp;#{MARK}#{closing}"
      else
        "#{text.rstrip}\n<p class=\"end-line\">#{MARK}</p>\n"
      end
    marked + footnotes + rest
  end
end

Liquid::Template.register_filter(EndMark)
