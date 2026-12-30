---
permalink: /assets/notice.js
---
{% comment %}
  Keep this source at the site root so include_relative works for nested pages too.
  The deferred script runs before the language switcher's DOMContentLoaded handler.
  Pages without a language switcher keep the English notice active.
{% endcomment %}
{%- if site.notice.enabled -%}
  {%- assign files = "en,jp,cn" | split: "," -%}
  {%- capture notices -%}
    {%- for file in files -%}
      {%- capture source -%}{% include_relative data/notice/{{ file }}.md %}{%- endcapture -%}
      {%- assign html = source | markdownify | strip -%}
      {%- if html != "" -%}
        {%- assign marker = file | replace: "cn", "zh" -%}
        <aside class="notice-bar lang lang-{{ marker }}{% if marker == 'en' %} active{% endif %}" lang="{{ marker | replace: 'jp', 'ja' }}">{{ html }}</aside>
      {%- endif -%}
    {%- endfor -%}
  {%- endcapture -%}
  {%- if notices != "" -%}
document.currentScript.insertAdjacentHTML("afterend", {{ notices | jsonify }});
  {%- endif -%}
{%- endif -%}
