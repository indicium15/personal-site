# Gives every post two facts, worked out before any page is built so that each
# page showing a post has the same ones:
#   minutes  its reading time at 200 words a minute
#   opening  its first paragraph that has words, without footnotes, as HTML text

class Summary < Jekyll::Generator
  SKIPPED = %r{<script.*?</script>|<!--.*?-->|<style.*?</style>|<.*?>}m
  FOOTNOTES = %r{<sup[^>]*id="fnref.*?</sup>|<div class="footnotes".*\z}m

  def generate(site)
    markdown = site.find_converter_instance(Jekyll::Converters::Markdown)
    site.posts.docs.each do |post|
      html = markdown.convert(post.content.gsub(/\{%.*?%\}|\{\{.*?\}\}/m, ""))
      post.data["minutes"] = html.gsub(SKIPPED, "").split.size / 200 + 1
      paragraphs = html.gsub(FOOTNOTES, "").scan(%r{<p\b[^>]*>(.*?)</p>}m)
      post.data["opening"] = paragraphs.map { |(text)| text.gsub(SKIPPED, "").split.join(" ") }.find { |text| text.match?(/[[:alnum:]]/) }
    end
  end
end
