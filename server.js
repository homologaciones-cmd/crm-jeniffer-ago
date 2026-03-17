const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const app = express();

// Conexión a Supabase
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://yujvnilrbafivwxgpeci.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl1anZuaWxyYmFmaXZ3eGdwZWNpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxNjAxMDAsImV4cCI6MjA4ODczNjEwMH0.Nvr5a0v4hw2SxEPYXJkED5p0pzA3clilIt1WEjI7QzU';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const COMERCIAL = 'Jeniffer Villegas';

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
      .eq('comercial', COMERCIAL)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error cargando leads:', error.message);
      return res.json({ status: 'error', leads: [], msg: error.message });
    }

    // Extraer lead_data de cada fila y reconstruir el array de leads
    const leads = (data || []).map(row => ({
      ...row.lead_data,
      id: row.lead_data.id || row.lead_id
    }));

    res.json({ status: 'ok', leads });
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

    // Obtener IDs actuales en Supabase para esta comercial
    const { data: existing } = await supabase
      .from('leads')
      .select('lead_id')
      .eq('comercial', COMERCIAL);

    const existingIds = (existing || []).map(r => String(r.lead_id));
    const newIds = leads.map(l => String(l.id));

    // Eliminar leads que ya no están en la lista
    const toDelete = existingIds.filter(id => !newIds.includes(id));
    if (toDelete.length > 0) {
      await supabase
        .from('leads')
        .delete()
        .eq('comercial', COMERCIAL)
        .in('lead_id', toDelete);
    }

    // Upsert todos los leads
    if (leads.length > 0) {
      const rows = leads.map(lead => ({
        lead_id: String(lead.id),
        comercial: COMERCIAL,
        lead_data: lead
      }));

      // Insertar o actualizar uno por uno para evitar conflictos
      for (const row of rows) {
        const { data: existingRow } = await supabase
          .from('leads')
          .select('id')
          .eq('lead_id', row.lead_id)
          .eq('comercial', COMERCIAL)
          .single();

        if (existingRow) {
          await supabase
            .from('leads')
            .update({ lead_data: row.lead_data })
            .eq('lead_id', row.lead_id)
            .eq('comercial', COMERCIAL);
        } else {
          await supabase
            .from('leads')
            .insert(row);
        }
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
  console.log(`AGO CRM activo en puerto ${PORT} — conectado a Supabase (${COMERCIAL})`);
});
