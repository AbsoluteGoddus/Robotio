import { mount } from 'svelte'
import './main.css'
import Menu from './Menu.svelte'



const menu = mount(Menu, {
  target: document.getElementById('menu')!,
})

export default menu
