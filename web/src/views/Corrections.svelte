<script>
  let { items = [], summary = '' } = $props();
</script>

{#if summary}<p>{summary}</p>{/if}
{#if items.length}
  {#each items as c}
    <div class="corr">
      <div><s>{c.original}</s></div>
      <div><b>{c.corrected}</b></div>
      <div class="mut small">{c.explanation}</div>
    </div>
  {/each}
{:else}
  <p class="mut">Sin errores que corregir en esta conversación.</p>
{/if}
