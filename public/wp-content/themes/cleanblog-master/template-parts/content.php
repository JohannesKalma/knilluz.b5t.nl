<?php
/**
 * Template part for displaying posts.
 *
 * @package Clean Blog
 */

?>

<div <?php post_class( 'post-preview' ); ?> id="post-<?php the_ID(); ?>">
	<p> <?php the_title( sprintf( '<a href="%s" rel="bookmark">', esc_url( get_permalink() ) ),'</a>'); cleanblog_posted_on(); ?> </p>
</div>
<!-- /.post-preview -->

<!--<hr>-->