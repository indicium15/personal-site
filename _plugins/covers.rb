# Gives every post a cover: `image` from the post's settings, or else the first
# picture (or video still) in its text that is stored on this site. Posts
# without one have no cover. `image: none` turns it off.
#
# Also gives it a thumb, the small square beside its title: assets/thumbs/name.jpg
# for a post with `card_picture: name.png`, or else the cover. ImageMagick makes one from the
# card's picture with
#   convert _cards/name.png -crop 440x440+0+23 +repage -resize 336x336 -strip -quality 80 assets/thumbs/name.jpg
# Uses only Ruby's standard library.

module Covers
  PICTURE = /\.(?:png|jpe?g|gif|webp)\z/i
  # The first picture can be written as HTML or Markdown.
  SOURCES = /<img[^>]*?\ssrc="([^"]+)"|<video[^>]*?\sposter="([^"]+)"|!\[[^\]]*\]\(([^)\s]+)/m

  module_function

  def find(site, post)
    chosen = post.data["image"]
    if chosen
      return if chosen == "none"
      return chosen if File.file?(File.join(site.source, chosen))

      Jekyll.logger.warn "Covers:", "#{post.relative_path} asks for #{chosen}, which doesn't exist"
    end
    text = post.content.gsub(/\{\{\s*['"]([^'"]*)['"]\s*\|\s*relative_url\s*\}\}/, '\1')
    text.scan(SOURCES).map(&:compact).map(&:first).find do |path|
      path.start_with?("/") && path.match?(PICTURE) && File.file?(File.join(site.source, path))
    end
  end

  def thumb(site, post)
    card = post.data["card_picture"] or return
    path = "/assets/thumbs/#{File.basename(card, '.*')}.jpg"
    return path if File.file?(File.join(site.source, path))

    Jekyll.logger.warn "Covers:", "#{path} is missing. The top of _plugins/covers.rb says how to make it."
    nil
  end

  # Width and height of a PNG, GIF, WebP or JPEG, or nil. Goes by the file's
  # contents, because its name can say something else.
  def size(file)
    data = File.binread(file)
    return data[16, 8].unpack("NN") if data.start_with?("\x89PNG".b)
    return data[6, 4].unpack("vv") if data.start_with?("GIF8")
    return webp_size(data) if data.start_with?("RIFF") && data[8, 4] == "WEBP"
    return unless data.start_with?("\xFF\xD8".b)

    at = 2
    while at + 9 < data.bytesize && data.getbyte(at) == 0xFF
      marker = data.getbyte(at + 1)
      if (0xC0..0xCF).cover?(marker) && ![0xC4, 0xC8, 0xCC].include?(marker)
        return data[at + 5, 4].unpack("nn").reverse
      end

      at += 2 + data[at + 2, 2].unpack1("n")
    end
  end

  def webp_size(data)
    case data[12, 4]
    when "VP8 " then data[26, 4].unpack("vv").map { |side| side & 0x3FFF }
    when "VP8L"
      bits = data[21, 4].unpack1("V")
      [(bits & 0x3FFF) + 1, (bits >> 14 & 0x3FFF) + 1]
    when "VP8X" then [data[24, 3], data[27, 3]].map { |side| (side + "\0").unpack1("V") + 1 }
    end
  end

  class Generator < Jekyll::Generator
    def generate(site)
      site.posts.docs.each do |post|
        post.data["cover"] = Covers.find(site, post)
        post.data["thumb"] = Covers.thumb(site, post) || post.data["cover"]
      end
    end
  end

  # width and height attributes, so the page doesn't jump when the picture arrives.
  module Filter
    def image_size(path)
      file = File.join(@context.registers[:site].source, path.to_s)
      width, height = Covers.size(file) if File.file?(file)
      width ? %(width="#{width}" height="#{height}") : ""
    end

    # For the rows of photos: a photo's size, its shape for site.css, and a class if it's a wide one
    def photo_shape(path)
      size = image_size(path)
      width, height = size.scan(/\d+/).map(&:to_f)
      return size unless height
      %(#{size} style="--r:#{(width / height).round(3)}"#{' class="across"' if width > height})
    end
  end
end

Liquid::Template.register_filter(Covers::Filter)
