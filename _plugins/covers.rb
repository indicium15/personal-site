# Gives every post a cover: `image` from the post's settings, or else the first
# picture (or video still) in its text that is stored on this site. Posts
# without one have no cover. `image: none` turns it off.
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

  # Width and height of a PNG, GIF or JPEG, or nil.
  def size(file)
    data = File.binread(file)
    return data[16, 8].unpack("NN") if data.start_with?("\x89PNG".b)
    return data[6, 4].unpack("vv") if data.start_with?("GIF8")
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

  class Generator < Jekyll::Generator
    def generate(site)
      site.posts.docs.each { |post| post.data["cover"] = Covers.find(site, post) }
    end
  end

  # width and height attributes, so the page doesn't jump when the picture arrives.
  module Filter
    def image_size(path)
      file = File.join(@context.registers[:site].source, path.to_s)
      width, height = Covers.size(file) if File.file?(file)
      width ? %(width="#{width}" height="#{height}") : ""
    end
  end
end

Liquid::Template.register_filter(Covers::Filter)
