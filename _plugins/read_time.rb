# Gives every post `minutes`, its reading time at 200 words a minute. Counted
# before any page is built, so each page that shows a post has the same number.

class ReadTime < Jekyll::Generator
  def generate(site)
    markdown = site.find_converter_instance(Jekyll::Converters::Markdown)
    site.posts.docs.each do |post|
      html = markdown.convert(post.content.gsub(/\{%.*?%\}|\{\{.*?\}\}/m, ""))
      words = html.gsub(%r{<script.*?</script>|<!--.*?-->|<style.*?</style>|<.*?>}m, "").split.size
      post.data["minutes"] = words / 200 + 1
    end
  end
end
