/* eslint-disable @typescript-eslint/no-unused-vars -- globals used by the shop pages */
// Northwind Outfitters: a small fake shop with known ground truth for the reliability evaluation.
// State lives in localStorage so each browser context starts empty.
const PRODUCTS = [
  { id: "trail-backpack", name: "Trail Backpack 28L", price: 89, category: "Bags", desc: "Water-resistant daypack with a laptop sleeve." },
  { id: "city-tote", name: "City Tote", price: 39, category: "Bags", desc: "Canvas tote for everyday errands." },
  { id: "rain-jacket", name: "Storm Rain Jacket", price: 129, category: "Jackets", desc: "Breathable, fully taped seams." },
  { id: "fleece", name: "Ridge Fleece", price: 59, category: "Jackets", desc: "Warm mid-layer fleece." },
  { id: "wool-socks", name: "Merino Wool Socks", price: 14, category: "Accessories", desc: "Cushioned hiking socks." },
  { id: "water-bottle", name: "Steel Water Bottle", price: 24, category: "Accessories", desc: "Keeps drinks cold for 24 hours." },
];

const cart = {
  read: () => JSON.parse(localStorage.getItem("cart") || "[]"),
  write: (items) => localStorage.setItem("cart", JSON.stringify(items)),
  add(id) {
    const items = cart.read();
    items.push(id);
    cart.write(items);
    renderHeader();
  },
};

function renderHeader() {
  const el = document.getElementById("cart-count");
  if (el) el.textContent = String(cart.read().length);
}

function money(n) {
  return `$${n.toFixed(2)}`;
}

document.addEventListener("DOMContentLoaded", renderHeader);
