# Link preview cards: draws a 1200 x 630 image with the title of each post when
# the site is built, so a new Markdown post gets its card with no extra work.
# Uses only Ruby's standard library. The letters come from card_font.json, which
# holds iA Writer Quattro as pixels at four sizes.
#
# A post can also have a picture beside its title. Its front matter then names a
# file in the _cards folder: `card_picture: kinnect.png`. The file has to be a
# 440 x 630 PNG with at most 190 colours, which ImageMagick makes with
#   convert photo.jpg -resize 440x630^ -gravity center -extent 440x630 -colors 190 PNG8:_cards/name.png

require "json"
require "zlib"

module Cards
  WIDTH = 1200
  HEIGHT = 630
  MARGIN = 80
  BACKGROUND = [0x30, 0x35, 0x1d].freeze
  TITLE = [0xec, 0xea, 0xdd].freeze
  NAME = [0xc3, 0xca, 0x8c].freeze
  LINE = [0xf9, 0x9d, 0x1b].freeze

  FONT = JSON.parse(File.read(File.join(__dir__, "card_font.json"), encoding: "UTF-8"))
  FONT.each_value { |face| face["pixels"] = Zlib::Inflate.inflate(face["pixels"].unpack1("m")).b }

  # Colours are stored in a palette: 0-31 fade from the background to the title
  # colour, 32-63 from the background to the name colour, and 64 is the line.
  # The colours of the picture follow.
  STEPS = 31
  LINE_COLOR = 2 * (STEPS + 1)
  PALETTE = begin
    fade = ->(to) { (0..STEPS).flat_map { |i| BACKGROUND.zip(to).map { |a, b| (a + (b - a) * i / STEPS.to_f).round } } }
    (fade.call(TITLE) + fade.call(NAME) + LINE).pack("C*")
  end

  # The picture sits at the right edge, and the title keeps clear of it.
  PICTURE_WIDTH = 440
  PICTURE_COLORS = 256 - PALETTE.bytesize / 3
  PICTURE_MARGIN = 64
  PICTURE_GAP = 36

  module_function

  # Letters the font lacks lose their accent, or become a question mark.
  def glyph(face, char)
    glyphs = face["glyphs"]
    glyphs[char] || glyphs[char.unicode_normalize(:nfd)[0]] || glyphs["?"]
  end

  def width(face, text)
    text.each_char.sum { |char| glyph(face, char)[4] }
  end

  # A dash stays with the word before it, so no line starts with one.
  def wrap(face, text, limit)
    words = text.split.slice_when { |_, after| !after.match?(/\A[-–—]\z/) }.map { |group| group.join(" ") }
    words.each_with_object([]) do |word, lines|
      if lines.any? && width(face, "#{lines.last} #{word}") <= limit
        lines[-1] = "#{lines.last} #{word}"
      else
        lines << word.dup
      end
    end
  end

  def draw(rows, face, text, left, top, offset)
    x = left.to_f
    text.each_char do |char|
      dx, dy, w, h, advance, start = glyph(face, char)
      h.times do |r|
        row = rows[top + dy + r] or next
        w.times do |c|
          column = x.round + dx + c
          next if column.negative? || column >= WIDTH

          shade = face["pixels"].getbyte(start + r * w + c) * STEPS / 255
          row.setbyte(column, offset + shade) if shade.positive?
        end
      end
      x += advance
    end
    x.round
  end

  def chunk(type, data)
    [data.bytesize].pack("N") + type + data + [Zlib.crc32(type + data)].pack("N")
  end

  # Reads a picture into its palette and its rows of palette numbers.
  def picture(path)
    data = File.binread(path)
    fail_for = ->(why) { raise "#{path} #{why}. The top of _plugins/cards.rb says how to make one." }
    fail_for.call("is not a PNG") unless data.start_with?("\x89PNG\r\n\x1A\n".b)

    chunks = Hash.new { |hash, type| hash[type] = "".b }
    at = 8
    while at < data.bytesize
      length = data.byteslice(at, 4).unpack1("N")
      chunks[data.byteslice(at + 4, 4)] << data.byteslice(at + 8, length)
      at += length + 12
    end

    unless chunks["IHDR"].unpack("NNC5") == [PICTURE_WIDTH, HEIGHT, 8, 3, 0, 0, 0]
      fail_for.call("is not a #{PICTURE_WIDTH} x #{HEIGHT} PNG with a palette")
    end
    fail_for.call("has more than #{PICTURE_COLORS} colours") if chunks["PLTE"].bytesize > PICTURE_COLORS * 3

    [chunks["PLTE"], unfilter(Zlib::Inflate.inflate(chunks["IDAT"]))]
  end

  # Undoes the filters that PNG applies to each row before compressing it.
  def unfilter(data)
    above = [0] * PICTURE_WIDTH
    Array.new(HEIGHT) do |r|
      filter, *row = data.byteslice(r * (PICTURE_WIDTH + 1), PICTURE_WIDTH + 1).bytes
      row.each_index do |c|
        left = c.zero? ? 0 : row[c - 1]
        corner = c.zero? ? 0 : above[c - 1]
        guess =
          case filter
          when 1 then left
          when 2 then above[c]
          when 3 then (left + above[c]) / 2
          when 4 then [left, above[c], corner].min_by.with_index { |v, i| [(left + above[c] - corner - v).abs, i] }
          else 0
          end
        row[c] = (row[c] + guess) & 255
      end
      above = row
    end
  end

  # The largest size at which the title fits. If none does, the end is cut off.
  def fit(title, faces, limit, height)
    faces.each do |face|
      lines = wrap(face, title, limit)
      return [face, lines] if lines.size * face["line"] <= height
    end
    face = faces.last
    lines = wrap(face, title, limit).first(height / face["line"])
    lines[-1] += "..."
    [face, lines]
  end

  def png(title, name, picture_path = nil)
    rows = Array.new(HEIGHT) { "\0".b * WIDTH }
    palette = PALETTE
    margin = MARGIN
    limit = WIDTH - 2 * MARGIN
    faces = FONT.values_at("large", "medium")

    if picture_path
      colors, pixels = picture(picture_path)
      first = palette.bytesize / 3
      palette += colors
      pixels.each_with_index do |row, r|
        rows[r][-PICTURE_WIDTH..] = row.map { |color| color + first }.pack("C*")
      end
      margin = PICTURE_MARGIN
      limit = WIDTH - PICTURE_WIDTH - PICTURE_GAP - margin
      faces << FONT["compact"]
    end

    face, lines = fit(title, faces, limit, 4 * FONT["large"]["line"])
    lines.each_with_index { |line, i| draw(rows, face, line, margin, 64 + i * face["line"], 0) }

    small = FONT["small"]
    top = HEIGHT - 64 - small["line"]
    right = draw(rows, small, name, margin, top, STEPS + 1)
    4.times { |i| rows[top + small["line"] + 4 + i][margin...right] = LINE_COLOR.chr.b * (right - margin) }

    header = [WIDTH, HEIGHT, 8, 3, 0, 0, 0].pack("NNC5")
    "\x89PNG\r\n\x1A\n".b + chunk("IHDR", header) + chunk("PLTE", palette) +
      chunk("IDAT", Zlib::Deflate.deflate(rows.map { |row| "\0".b + row }.join, 9)) + chunk("IEND", "")
  end

  class Card < Jekyll::StaticFile
    def initialize(site, file, title, author, picture)
      super(site, site.source, "cards", file)
      @title = title
      @author = author
      @picture = picture
    end

    def write(dest)
      target = destination(dest)
      image = (@@drawn ||= {})[name] ||= Cards.png(@title, @author, @picture)
      return false if File.exist?(target) && File.binread(target) == image

      FileUtils.mkdir_p(File.dirname(target))
      File.binwrite(target, image)
      true
    end

    def modified_time
      @site.time
    end

    # Keeps the images out of the sitemap.
    def defaults
      { "sitemap" => false }
    end
  end

  class Generator < Jekyll::Generator
    def generate(site)
      name = site.config["title"]
      site.posts.docs.each do |post|
        title = post.data["title"].to_s.strip
        picture = post.data["card_picture"] && File.join(site.source, "_cards", post.data["card_picture"])
        # Chat apps remember a card by its address, so it changes with the card.
        version = Zlib.crc32([title, name, picture && File.binread(picture)].map { |part| part.to_s.b }.join("\n")).to_s(16)
        file = "#{post.date.strftime('%Y-%m-%d')}-#{post.data['slug']}-#{version}.png"
        site.static_files << Card.new(site, file, title, name, picture)
        post.data["card"] = "/cards/#{file}"
      end
    end
  end
end
