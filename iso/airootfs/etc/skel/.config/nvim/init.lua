vim.opt.number = true
vim.opt.relativenumber = true
vim.opt.signcolumn = "yes"
vim.opt.ignorecase = true
vim.opt.smartcase = true
vim.opt.expandtab = true
vim.opt.shiftwidth = 4
vim.opt.undofile = true
vim.opt.updatetime = 250
local theme = vim.fn.expand("~/.config/hemos/nvim-theme.lua")
if vim.fn.filereadable(theme) == 1 then dofile(theme) end
