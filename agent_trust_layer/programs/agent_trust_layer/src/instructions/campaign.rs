use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token_interface::{self, CloseAccount, Mint, TokenAccount, TokenInterface, TransferChecked},
};

use crate::{
    constants::*,
    error::AtlError,
    events::CampaignEvent,
    state::{Campaign, ProtocolConfig},
};

#[derive(Accounts)]
#[instruction(campaign_id: u64)]
pub struct CreateCampaign<'info> {
    #[account(mut)]
    pub sponsor: Signer<'info>,

    // Referencing the singleton forces initialize_protocol to run first, so the
    // fee skim in fund_campaign can never be bypassed by racing campaign creation.
    #[account(
        seeds = [PROTOCOL_SEED],
        bump = protocol_config.bump,
    )]
    pub protocol_config: Box<Account<'info, ProtocolConfig>>,

    #[account(
        init,
        payer = sponsor,
        space = Campaign::DISCRIMINATOR.len() + Campaign::INIT_SPACE,
        seeds = [CAMPAIGN_SEED, sponsor.key().as_ref(), &campaign_id.to_le_bytes()],
        bump
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        init,
        payer = sponsor,
        associated_token::mint = mint,
        associated_token::authority = campaign,
    )]
    pub campaign_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Interface<'info, TokenInterface>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_campaign(
    ctx: Context<CreateCampaign>,
    campaign_id: u64,
    name: [u8; 32],
    rebate_bps: u16,
    max_rebate_per_compartment: u64,
    end_time: i64,
    sponsored_destinations: Vec<Pubkey>,
) -> Result<()> {
    require!(
        rebate_bps > 0 && rebate_bps as u64 <= BPS_DENOMINATOR,
        AtlError::InvalidBps
    );
    require!(
        !sponsored_destinations.is_empty()
            && sponsored_destinations.len() <= MAX_SPONSORED_DESTINATIONS,
        AtlError::TooManySponsoredDestinations
    );

    let now = Clock::get()?.unix_timestamp;
    require!(end_time == 0 || end_time > now, AtlError::CampaignExpired);

    let campaign = &mut ctx.accounts.campaign;
    campaign.sponsor_authority = ctx.accounts.sponsor.key();
    campaign.mint = ctx.accounts.mint.key();
    campaign.campaign_id = campaign_id;
    campaign.name = name;
    campaign.sponsored_destinations = sponsored_destinations;
    campaign.rebate_bps = rebate_bps;
    campaign.max_rebate_per_compartment = max_rebate_per_compartment;
    campaign.end_time = end_time;
    campaign.status = CAMPAIGN_ACTIVE;
    campaign.total_funded = 0;
    campaign.total_rebated = 0;
    campaign.clip_count = 0;
    campaign.bump = ctx.bumps.campaign;
    campaign._reserved = [0u8; 32];

    emit!(CampaignEvent {
        campaign: campaign.key(),
        sponsor: ctx.accounts.sponsor.key(),
        action: CAMPAIGN_ACTION_CREATED,
        amount: 0,
        timestamp: now,
    });

    Ok(())
}

/// Anyone may fund a campaign (sponsor, community, matching programs). The
/// protocol fee is skimmed here — the one revenue point — so the rebate hot
/// path stays fee-free.
#[derive(Accounts)]
pub struct FundCampaign<'info> {
    pub funder: Signer<'info>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = funder,
    )]
    pub funder_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        has_one = mint,
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
        constraint = campaign.status != CAMPAIGN_CLOSED @ AtlError::CampaignInactive,
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = campaign,
    )]
    pub campaign_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = protocol_config.bump,
    )]
    pub protocol_config: Box<Account<'info, ProtocolConfig>>,

    #[account(
        mut,
        token::mint = mint,
        constraint = protocol_fee_ata.owner == protocol_config.fee_destination @ AtlError::Unauthorized,
    )]
    pub protocol_fee_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_fund_campaign(ctx: Context<FundCampaign>, amount: u64) -> Result<()> {
    require!(amount > 0, AtlError::InvalidAmount);

    let fee_bps = ctx.accounts.protocol_config.fee_bps as u64;
    let fee = amount
        .checked_mul(fee_bps)
        .ok_or(AtlError::Overflow)?
        .checked_div(BPS_DENOMINATOR)
        .ok_or(AtlError::Overflow)?;
    let net = amount.checked_sub(fee).ok_or(AtlError::Overflow)?;
    require!(net > 0, AtlError::InvalidAmount);

    let decimals = ctx.accounts.mint.decimals;
    if fee > 0 {
        let cpi_ctx = CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.funder_ata.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.protocol_fee_ata.to_account_info(),
                authority: ctx.accounts.funder.to_account_info(),
            },
        );
        token_interface::transfer_checked(cpi_ctx, fee, decimals)?;
    }
    let cpi_ctx = CpiContext::new(
        ctx.accounts.token_program.key(),
        TransferChecked {
            from: ctx.accounts.funder_ata.to_account_info(),
            mint: ctx.accounts.mint.to_account_info(),
            to: ctx.accounts.campaign_vault.to_account_info(),
            authority: ctx.accounts.funder.to_account_info(),
        },
    );
    token_interface::transfer_checked(cpi_ctx, net, decimals)?;

    let campaign = &mut ctx.accounts.campaign;
    campaign.total_funded = campaign
        .total_funded
        .checked_add(net)
        .ok_or(AtlError::Overflow)?;

    emit!(CampaignEvent {
        campaign: campaign.key(),
        sponsor: campaign.sponsor_authority,
        action: CAMPAIGN_ACTION_FUNDED,
        amount: net,
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct SetCampaignStatus<'info> {
    pub sponsor: Signer<'info>,

    #[account(
        mut,
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
        constraint = campaign.sponsor_authority == sponsor.key() @ AtlError::Unauthorized,
        constraint = campaign.status != CAMPAIGN_CLOSED @ AtlError::CampaignInactive,
    )]
    pub campaign: Box<Account<'info, Campaign>>,
}

pub fn handle_set_campaign_status(ctx: Context<SetCampaignStatus>, status: u8) -> Result<()> {
    require!(
        status == CAMPAIGN_ACTIVE || status == CAMPAIGN_PAUSED,
        AtlError::CampaignInactive
    );

    let campaign = &mut ctx.accounts.campaign;
    campaign.status = status;

    emit!(CampaignEvent {
        campaign: campaign.key(),
        sponsor: campaign.sponsor_authority,
        action: if status == CAMPAIGN_PAUSED {
            CAMPAIGN_ACTION_PAUSED
        } else {
            CAMPAIGN_ACTION_RESUMED
        },
        amount: 0,
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

/// Drain the vault back to the sponsor and mark the campaign CLOSED. The
/// Campaign account itself stays alive so clips can verify the campaign ended
/// before releasing (a re-clip would otherwise reset `rebate_claimed`).
#[derive(Accounts)]
pub struct CloseCampaign<'info> {
    #[account(mut)]
    pub sponsor: Signer<'info>,

    #[account(
        mut,
        has_one = mint,
        seeds = [CAMPAIGN_SEED, campaign.sponsor_authority.as_ref(), &campaign.campaign_id.to_le_bytes()],
        bump = campaign.bump,
        constraint = campaign.sponsor_authority == sponsor.key() @ AtlError::Unauthorized,
        constraint = campaign.status != CAMPAIGN_CLOSED @ AtlError::CampaignInactive,
    )]
    pub campaign: Box<Account<'info, Campaign>>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = campaign,
    )]
    pub campaign_vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = mint,
        constraint = sponsor_ata.owner == sponsor.key() @ AtlError::Unauthorized,
    )]
    pub sponsor_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    pub mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Interface<'info, TokenInterface>,
}

pub fn handle_close_campaign(ctx: Context<CloseCampaign>) -> Result<()> {
    let sponsor_key = ctx.accounts.campaign.sponsor_authority;
    let campaign_id = ctx.accounts.campaign.campaign_id;
    let bump = ctx.accounts.campaign.bump;
    let id_bytes = campaign_id.to_le_bytes();
    let signer_seeds: &[&[&[u8]]] = &[&[CAMPAIGN_SEED, sponsor_key.as_ref(), &id_bytes, &[bump]]];

    let residual = ctx.accounts.campaign_vault.amount;
    if residual > 0 {
        let decimals = ctx.accounts.mint.decimals;
        let cpi_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.campaign_vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.sponsor_ata.to_account_info(),
                authority: ctx.accounts.campaign.to_account_info(),
            },
            signer_seeds,
        );
        token_interface::transfer_checked(cpi_ctx, residual, decimals)?;
    }

    let close_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.campaign_vault.to_account_info(),
            destination: ctx.accounts.sponsor.to_account_info(),
            authority: ctx.accounts.campaign.to_account_info(),
        },
        signer_seeds,
    );
    token_interface::close_account(close_ctx)?;

    ctx.accounts.campaign.status = CAMPAIGN_CLOSED;

    emit!(CampaignEvent {
        campaign: ctx.accounts.campaign.key(),
        sponsor: sponsor_key,
        action: CAMPAIGN_ACTION_CLOSED,
        amount: residual,
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}
