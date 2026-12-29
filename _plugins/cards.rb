# Link preview cards: draws a 1200 x 630 image with the title of each post when
# the site is built, so a new Markdown post gets its card with no extra work.
# Uses only Ruby's standard library. The letters come from card_font.json, which
# holds iA Writer Quattro as pixels at three sizes.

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

  # Colours are stored in a palette: 0-126 fade from the background to the title
  # colour, 127-253 from the background to the name colour, and 254 is the line.
  STEPS = 126
  PALETTE = begin
    fade = ->(to) { (0..STEPS).flat_map { |i| BACKGROUND.zip(to).map { |a, b| (a + (b - a) * i / STEPS.to_f).round } } }
    (fade.call(TITLE) + fade.call(NAME) + LINE).pack("C*")
  end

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
  def wrap(face, text)
    words = text.split.slice_when { |_, after| !after.match?(/\A[-–—]\z/) }.map { |group| group.join(" ") }
    words.each_with_object([]) do |word, lines|
      if lines.any? && width(face, "#{lines.last} #{word}") <= WIDTH - 2 * MARGIN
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

  def png(title, name)
    rows = Array.new(HEIGHT) { "\0".b * WIDTH }

    face = FONT["large"]
    lines = wrap(face, title)
    if lines.size > 4
      face = FONT["medium"]
      lines = wrap(face, title)
      lines = lines.first(5).tap { |kept| kept[-1] += "..." } if lines.size > 5
    end
    lines.each_with_index { |line, i| draw(rows, face, line, MARGIN, 64 + i * face["line"], 0) }

    if name
      small = FONT["small"]
      top = HEIGHT - 64 - small["line"]
      right = draw(rows, small, name, MARGIN, top, STEPS + 1)
      4.times { |i| rows[top + small["line"] + 4 + i][MARGIN...right] = "\xFE".b * (right - MARGIN) }
    end

    header = [WIDTH, HEIGHT, 8, 3, 0, 0, 0].pack("NNC5")
    "\x89PNG\r\n\x1A\n".b + chunk("IHDR", header) + chunk("PLTE", PALETTE) +
      chunk("IDAT", Zlib::Deflate.deflate(rows.map { |row| "\0".b + row }.join, 9)) + chunk("IEND", "")
  end

  class Card < Jekyll::StaticFile
    def initialize(site, file, title, name)
      super(site, site.source, "cards", file)
      @title = title
      @name = name
    end

    def write(dest)
      target = destination(dest)
      image = (@@drawn ||= {})[[@title, @name]] ||= Cards.png(@title, @name)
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
      site.static_files << Card.new(site, "site.png", name, nil)
      site.posts.docs.each do |post|
        file = "#{post.date.strftime('%Y-%m-%d')}-#{post.data['slug']}.png"
        site.static_files << Card.new(site, file, post.data["title"].to_s.strip, name)
        post.data["card"] = "/cards/#{file}"
      end
    end
  end
end
