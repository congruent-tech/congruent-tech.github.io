---
layout: default
title: Insights
permalink: /en/insights/
---
<div class="wrap page">
  <p class="kicker">Insights</p>
  <h1 class="measure">Insights</h1>
  <p class="lead">Technical articles and guides from our own work, organized by topic.</p>

  <section class="section">
    <div class="section-head"><h2>Latest Articles</h2></div>
    {% include latest-writing.html limit=6 %}
  </section>

  {%- assign insights = site.pages | where_exp: "p", "p.url contains '/en/insights/' and p.url != '/en/insights/'" -%}
  {%- capture topics -%}
  /ai/|AI &amp; Machine Learning|Agents, retrieval and the tools behind them.
  /iot/|IoT &amp; Security|Device security, cryptography and embedded systems.
  /shell/|Shell &amp; Terminal|Configuration guides and best practices for shell environments.
  /python/|Python Development|Python environment management and development tools.
  /vector-database/|Vector Databases|Databases for AI and machine learning.
  /seo-web/|SEO &amp; Web Optimization|Modern SEO strategies and web performance.
  {%- endcapture -%}
  {%- assign rows = topics | strip | newline_to_br | split: "<br />" -%}
  {%- for row in rows -%}
    {%- assign f = row | strip | split: "|" -%}
    {%- assign key = f[0] -%}
    {%- assign list = insights | where_exp: "p", "p.url contains key" | sort: "url" -%}
    {%- if key == "/ai/" -%}{%- assign list = list | concat: site.posts -%}{%- endif -%}
    {%- if list.size > 0 %}
  <section class="section">
    <div class="section-head"><h2>{{ f[1] }}</h2><span class="small muted">{{ list.size }} article{% if list.size != 1 %}s{% endif %}</span></div>
    <p class="muted small" style="margin:.5rem 0 0">{{ f[2] }}</p>
    <ul class="entries compact">
      {%- for post in list %}
      <li><a href="{{ post.url }}"><span class="meta">{% if post.date %}{{ post.date | date: "%b %Y" }}{% endif %}</span><span class="title">{{ post.title }}</span></a></li>
      {%- endfor %}
    </ul>
  </section>
    {%- endif -%}
  {%- endfor %}

  <section class="section measure">
    <h2>Have a topic in mind?</h2>
    <p>We are always looking for new topics to explore. Write to <a href="mailto:{{ site.email }}">{{ site.email }}</a> with your suggestions.</p>
  </section>
</div>
