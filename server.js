const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const app = express();

// Conexión a Supabase
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://yujvnilrbafivwxgpeci.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl1anZuaWxyYmFmaXZ3eGdwZWNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNjAxMDAsImV4cCI6MjA4ODczNjEwMH0.Nvr5a0v4hw2SxEPYXJkED5p0pzA3clilIt1WEjI7QzU';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Ruta principal
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Cargar leads desde Supabase
app.get('/api/load', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .order('id', { ascending: false });

    if (error) {
      console.error('Error cargando leads:', error.message);
      return res.json({ status: 'error', leads: [], msg: error.message });
    }
    res.json({ status: 'ok', leads: data || [] });
  } catch (e) {
    console.error('Error en /api/load:', e.message);
    res.json({ status: 'error', leads: [], msg: e.message });
  }
});

// Guardar leads en Supabase
app.post('/api/save', async (req, res) => {
  try {
    const { leads } = req.body;
    if (!Array.isArray(leads)) {
      return res.status(400).json({ status: 'error', msg: 'Formato incorrecto' });
    }

    // Obtener IDs actuales en Supabase
    const { data: existing } = await supabase.from('leads').select('id');
    const existingIds = (existing || []).map(r => r.id);
    const newIds = leads.map(l => l.id);

    // Eliminar leads que ya no están en la lista
    const toDelete = existingIds.filter(id => !newIds.includes(id));
    if (toDelete.length > 0) {
      await supabase.from('leads').delete().in('id', toDelete);
    }

    // Upsert todos los leads (inserta o actualiza)
    if (leads.length > 0) {
      const { error } = await supabase
        .from('leads')
        .upsert(leads, { onConflict: 'id' });

      if (error) {
        console.error('Error guardando leads:', error.message);
        return res.status(500).json({ status: 'error', msg: error.message });
      }
    }

    res.json({ status: 'ok', count: leads.length });
  } catch (e) {
    console.error('Error en /api/save:', e.message);
    res.status(500).json({ status: 'error', msg: e.message });
  }
});

// Health check para Render
app.get('/ping', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`AGO CRM activo en puerto ${PORT} — conectado a Supabase`);
});
