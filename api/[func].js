// api/[func].js - Vercel Serverless Function
const { createClient } = require('@supabase/supabase-js');

let _supabase;
function getSupabase() {
  if (!_supabase) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error("SUPABASE_URL atau SUPABASE_KEY belum diset di Vercel Environment Variables.");
    }
    _supabase = createClient(url, key);
  }
  return _supabase;
}

function send(res, data, status = 200) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  return res.status(status).json(data);
}

// Vercel otomatis parse body JSON, jadi kita ambil dari req.body
function getBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,PATCH,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  }

  try {
    const sb = getSupabase();
    const { func } = req.query;
    const body = getBody(req);

    // ==================== MENU ====================
    if (func === 'menu') {
      if (req.method === 'GET') {
        const [{ data: categories }, { data: menus }, { data: groups }, { data: menuAddons }, { data: addons }] = await Promise.all([
          sb.from('categories').select('*').eq('is_active', true).order('sort_order'),
          sb.from('menu_items').select('*').eq('is_active', true).order('sort_order'),
          sb.from('variant_groups').select('*, options:variant_options(*)').order('sort_order'),
          sb.from('menu_addons').select('menu_id, addon_id, addons:id(*)'),
          sb.from('addons').select('*').eq('is_active', true).order('name'),
        ]);

        const result = (menus || []).map((m) => ({
          ...m,
          variant_groups: (groups || []).filter((g) => g.menu_id === m.id),
          addons: (menuAddons || []).filter((ma) => ma.menu_id === m.id).map((ma) => ma.addons),
        }));

        return send(res, { categories: categories || [], menus: result, addons: addons || [] });
      }

      if (req.method === 'POST') {
        const { menu, variant_groups, addon_ids } = body;
        const { data, error } = await sb.from('menu_items').insert({
          category_id: menu.category_id,
          name: menu.name,
          description: menu.description || '',
          base_price: menu.base_price,
          emoji: menu.emoji || '☕',
          is_active: true,
          sort_order: menu.sort_order || 0,
        }).select().single();
        if (error) return send(res, { error: error.message }, 400);

        if (variant_groups?.length) {
          for (const g of variant_groups) {
            const { data: vg } = await sb.from('variant_groups').insert({
              menu_id: data.id, name: g.name, is_required: g.is_required, sort_order: g.sort_order || 0
            }).select().single();
            if (g.options?.length) {
              await sb.from('variant_options').insert(g.options.map(o => ({
                group_id: vg.id, name: o.name, price_modifier: o.price_modifier || 0, sort_order: o.sort_order || 0
              })));
            }
          }
        }
        if (addon_ids?.length) {
          await sb.from('menu_addons').insert(addon_ids.map(id => ({ menu_id: data.id, addon_id: id })));
        }
        return send(res, { data });
      }

      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const { data, error } = await sb.from('menu_items').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }

      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('menu_items').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== CATEGORIES ====================
    if (func === 'categories') {
      if (req.method === 'GET') {
        const { data, error } = await sb.from('categories').select('*').order('sort_order');
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const { data, error } = await sb.from('categories').insert(body).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const { data, error } = await sb.from('categories').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('categories').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== ADDONS ====================
    if (func === 'addons') {
      if (req.method === 'GET') {
        const { data, error } = await sb.from('addons').select('*').order('name');
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const { data, error } = await sb.from('addons').insert(body).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const { data, error } = await sb.from('addons').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('addons').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== TABLES ====================
    if (func === 'tables') {
      if (req.method === 'GET') {
        const { data, error } = await sb.from('tables').select('*').order('id');
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const { data, error } = await sb.from('tables').insert(body).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const { data, error } = await sb.from('tables').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('tables').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== ORDERS ====================
    if (func === 'orders') {
      if (req.method === 'GET') {
        const { from, to, status, id, limit } = req.query;
        let q = sb.from('orders').select('*, items:order_items(*)').order('created_at', { ascending: false });
        if (id) q = q.eq('id', id);
        if (from) q = q.gte('created_at', from);
        if (to) q = q.lte('created_at', to);
        if (status) q = q.eq('status', status);
        if (limit) q = q.limit(parseInt(limit));
        else q = q.limit(500);
        const { data, error } = await q;
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }

      if (req.method === 'POST') {
        const { order, items } = body;
        const orderStatus = order.status || 'completed';

        const { data: orderData, error: orderErr } = await sb.from('orders').insert({
          table_id: order.table_id || null,
          order_type: order.order_type || 'dine-in',
          subtotal: order.subtotal || 0,
          discount_type: order.discount_type || 'amount',
          discount_value: order.discount_value || 0,
          discount_amount: order.discount_amount || 0,
          tax_percent: order.tax_percent || 0,
          tax_amount: order.tax_amount || 0,
          total: order.total || 0,
          payment_method: order.payment_method || 'cash',
          payment_amount: order.payment_amount || 0,
          change_amount: order.change_amount || 0,
          status: orderStatus,
          customer_name: order.customer_name || null,
          cashier_name: order.cashier_name || 'Kasir',
          notes: order.notes || null,
        }).select().single();

        if (orderErr) return send(res, { error: orderErr.message }, 400);

        if (items?.length) {
          const orderItems = items.map(it => ({
            order_id: orderData.id,
            menu_id: it.menu_id,
            menu_name: it.menu_name,
            quantity: it.quantity,
            base_price: it.base_price,
            variants: it.variants,
            variant_price: it.variant_price || 0,
            addons: it.addons,
            addons_price: it.addons_price || 0,
            unit_price: it.unit_price,
            line_total: it.line_total,
            notes: it.notes || null,
          }));
          await sb.from('order_items').insert(orderItems);

          if (orderStatus === 'completed') {
            await reduceStock(sb, items, orderData.order_number);
          }
        }

        if (order.table_id) {
          if (orderStatus === 'completed') {
            await sb.from('tables').update({ status: 'available', current_order_id: null }).eq('id', order.table_id);
          } else if (orderStatus === 'held') {
            await sb.from('tables').update({ status: 'held', current_order_id: orderData.id }).eq('id', order.table_id);
          }
        }

        const { data: full } = await sb.from('orders').select('*, items:order_items(*)').eq('id', orderData.id).single();
        return send(res, { data: full });
      }

      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const { data, error } = await sb.from('orders').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);

        if (updates.status === 'completed') {
          const { data: full } = await sb.from('orders').select('*, items:order_items(*)').eq('id', id).single();
          await reduceStock(sb, full.items || [], full.order_number);
          if (full.table_id) {
            await sb.from('tables').update({ status: 'available', current_order_id: null }).eq('id', full.table_id);
          }
        }
        return send(res, { data });
      }

      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('orders').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== STOCK ====================
    if (func === 'stock') {
      if (req.method === 'GET') {
        const { data, error } = await sb.from('raw_materials').select('*').order('name');
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const { data, error } = await sb.from('raw_materials').insert(body).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'PUT') {
        const { id, ...updates } = body;
        const prev = await sb.from('raw_materials').select('stock').eq('id', id).single();
        const { data, error } = await sb.from('raw_materials').update(updates).eq('id', id).select().single();
        if (error) return send(res, { error: error.message }, 400);
        if (updates.stock !== undefined && prev.data) {
          const diff = Number(updates.stock) - Number(prev.data.stock);
          await sb.from('stock_transactions').insert({
            material_id: id, type: 'adjustment', quantity: diff, notes: 'Manual adjustment'
          });
        }
        return send(res, { data });
      }
      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('raw_materials').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== RECIPES ====================
    if (func === 'recipes') {
      if (req.method === 'GET') {
        const { menu_id } = req.query;
        let q = sb.from('recipes').select('*, material:raw_materials(*)');
        if (menu_id) q = q.eq('menu_id', menu_id);
        const { data, error } = await q;
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const arr = Array.isArray(body) ? body : [body];
        const { data, error } = await sb.from('recipes').upsert(arr, { onConflict: 'menu_id,material_id' }).select();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'DELETE') {
        const { id } = req.query;
        const { error } = await sb.from('recipes').delete().eq('id', id);
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { success: true });
      }
    }

    // ==================== REPORTS ====================
    if (func === 'reports') {
      const { from, to } = req.query;
      const fromDate = from || new Date(Date.now() - 7 * 86400000).toISOString();
      const toDate = to || new Date().toISOString();

      const { data: orders } = await sb.from('orders')
        .select('id, total, created_at, order_type, status, items:order_items(quantity, menu_name)')
        .eq('status', 'completed')
        .gte('created_at', fromDate)
        .lte('created_at', toDate)
        .order('created_at', { ascending: false });

      const list = orders || [];
      const totalSales = list.reduce((s, o) => s + Number(o.total), 0);
      const totalOrders = list.length;
      const totalCups = list.reduce((s, o) => s + (o.items?.reduce((ss, i) => ss + i.quantity, 0) || 0), 0);

      const byDay = {};
      list.forEach((o) => {
        const d = new Date(o.created_at).toISOString().slice(0, 10);
        if (!byDay[d]) byDay[d] = { date: d, sales: 0, orders: 0, cups: 0 };
        byDay[d].sales += Number(o.total);
        byDay[d].orders += 1;
        byDay[d].cups += o.items?.reduce((s, i) => s + i.quantity, 0) || 0;
      });

      const byMenu = {};
      list.forEach((o) => {
        o.items?.forEach((it) => {
          if (!byMenu[it.menu_name]) byMenu[it.menu_name] = { name: it.menu_name, qty: 0, revenue: 0 };
          byMenu[it.menu_name].qty += it.quantity;
        });
      });

      const topMenus = Object.values(byMenu).sort((a, b) => b.qty - a.qty).slice(0, 10);

      return send(res, {
        total_sales: totalSales,
        total_orders: totalOrders,
        total_cups: totalCups,
        by_day: Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date)),
        top_menus: topMenus,
        orders: list,
      });
    }

    // ==================== STOCK TRANSACTIONS ====================
    if (func === 'stock-transactions') {
      if (req.method === 'GET') {
        const { material_id, limit } = req.query;
        let q = sb.from('stock_transactions').select('*, material:raw_materials(name,unit)').order('created_at', { ascending: false });
        if (material_id) q = q.eq('material_id', material_id);
        q = q.limit(parseInt(limit || 100));
        const { data, error } = await q;
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
      if (req.method === 'POST') {
        const { data, error } = await sb.from('stock_transactions').insert(body).select().single();
        if (error) return send(res, { error: error.message }, 400);
        return send(res, { data });
      }
    }

    return send(res, { error: 'Endpoint not found', func }, 404);
  } catch (e) {
    return send(res, { error: e.message }, 500);
  }
};

async function reduceStock(sb, items, orderNumber) {
  const menuIds = [...new Set(items.map((i) => i.menu_id).filter(Boolean))];
  if (!menuIds.length) return;
  const { data: recipes } = await sb.from('recipes').select('*, material:raw_materials(*)').in('menu_id', menuIds);
  if (!recipes?.length) return;

  const changes = {};
  items.forEach((it) => {
    recipes.filter((r) => r.menu_id === it.menu_id).forEach((r) => {
      changes[r.material_id] = (changes[r.material_id] || 0) + r.quantity * it.quantity;
    });
  });

  for (const [mid, qty] of Object.entries(changes)) {
    const { data: mat } = await sb.from('raw_materials').select('stock').eq('id', mid).single();
    if (mat) {
      const newStock = Math.max(0, Number(mat.stock) - qty);
      await sb.from('raw_materials').update({ stock: newStock }).eq('id', mid);
      await sb.from('stock_transactions').insert({
        material_id: mid, type: 'out', quantity: qty, reference: orderNumber
      });
    }
  }
}
