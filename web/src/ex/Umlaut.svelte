<script>
  // Botones ä ö ü ß para quien no tiene teclado alemán. Insertan la letra en el último campo
  // de escritura usado dentro del mismo ejercicio (.ex), donde esté el cursor.
  import { onMount } from 'svelte';
  let root;
  let last = null;
  onMount(() => {
    const box = root.closest('.ex') ?? document;
    const track = (e) => { if (e.target.matches?.('input[type=text], input:not([type]), textarea')) last = e.target; };
    box.addEventListener('focusin', track);
    return () => box.removeEventListener('focusin', track);
  });
  function put(ch) {
    const box = root.closest('.ex') ?? document;
    const el = last && !last.disabled && document.contains(last) ? last : box.querySelector('input:not(:disabled), textarea:not(:disabled)');
    if (!el) return;
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    el.setRangeText(ch, s, e, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));   // para que bind:value se entere
    el.focus();
  }
</script>

<div class="umlaut" bind:this={root}>
  {#each ['ä', 'ö', 'ü', 'ß'] as ch}
    <!-- pointerdown con preventDefault: no se pierde el foco del campo ni se cierra el teclado -->
    <button type="button" onpointerdown={(e) => e.preventDefault()} onclick={() => put(ch)}>{ch}</button>
  {/each}
</div>

<style>
  .umlaut { display: flex; gap: 6px; justify-content: center; margin: 8px 0; }
  .umlaut button { min-width: 44px; padding: 8px 0; font-size: 17px; }
</style>
